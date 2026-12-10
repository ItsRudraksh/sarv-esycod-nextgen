import { useMemo, useState, type FormEvent } from 'react';
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  useReactTable,
} from '@tanstack/react-table';
import { Lock, Pencil, Plus, Shield, Unlock, Users } from 'lucide-react';
import { toast } from 'sonner';
import { z } from 'zod';
import { ApiError } from '../../lib/api';
import type { UserCreatePayload, UserRecord, UserUpdatePayload } from '../../lib/types';
import { formatDate } from '../../lib/utils';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Card, CardContent } from '../../components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../../components/ui/dialog';
import { Input, NativeSelect } from '../../components/ui/input';
import { Label } from '../../components/ui/label';
import {
  useCreateUser,
  useDepartments,
  useUnlockUser,
  useUpdateUser,
  useUserGroups,
  useUsers,
} from '../master-data/masterDataQueries';

interface CapabilityDef {
  key:
    | 'canApproveProduct'
    | 'canApproveCustomer'
    | 'canAddChecklist'
    | 'canPrintPacking'
    | 'canPrintLabel'
    | 'canApproveCoa';
  label: string;
  shortLabel: string;
}

const CAPABILITIES: CapabilityDef[] = [
  { key: 'canApproveProduct', label: 'Approve Products', shortLabel: 'Approve Prod' },
  { key: 'canApproveCustomer', label: 'Approve Customers', shortLabel: 'Approve Cust' },
  { key: 'canAddChecklist', label: 'Add QA Checklists', shortLabel: 'QA Checklist' },
  { key: 'canPrintPacking', label: 'Print Packing Slips', shortLabel: 'Print Packing' },
  { key: 'canPrintLabel', label: 'Print Container Labels', shortLabel: 'Print Label' },
  { key: 'canApproveCoa', label: 'Approve CoA', shortLabel: 'Approve CoA' },
];

const userBaseSchema = z.object({
  email: z.string().trim().email('Enter a valid work email.'),
  displayName: z.string().trim().min(2, 'Display name is required.'),
  groupId: z.string().min(1, 'Select a user group.'),
  departmentId: z.string(),
  password: z.string(),
  expireOn: z.string(),
  isActive: z.boolean(),
  canApproveProduct: z.boolean(),
  canApproveCustomer: z.boolean(),
  canAddChecklist: z.boolean(),
  canPrintPacking: z.boolean(),
  canPrintLabel: z.boolean(),
  canApproveCoa: z.boolean(),
});

type UserFormState = z.infer<typeof userBaseSchema>;

const EMPTY_FORM: UserFormState = {
  email: '',
  displayName: '',
  groupId: '',
  departmentId: '',
  password: '',
  expireOn: '',
  isActive: true,
  canApproveProduct: false,
  canApproveCustomer: false,
  canAddChecklist: false,
  canPrintPacking: false,
  canPrintLabel: false,
  canApproveCoa: false,
};

function isUserLocked(user: UserRecord): boolean {
  if (!user.lockedUntil) return false;
  return new Date(user.lockedUntil).getTime() > Date.now();
}

const columnHelper = createColumnHelper<UserRecord>();

export function UsersPage() {
  const usersQuery = useUsers();
  const groupsQuery = useUserGroups();
  const departmentsQuery = useDepartments();

  const createUser = useCreateUser();
  const updateUser = useUpdateUser();
  const unlockUser = useUnlockUser();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<UserRecord | null>(null);
  const [form, setForm] = useState<UserFormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);

  function openCreate() {
    setEditing(null);
    setForm({
      ...EMPTY_FORM,
      groupId: groupsQuery.data?.[2]?.id ? String(groupsQuery.data[2].id) : '',
    });
    setFormError(null);
    setDialogOpen(true);
  }

  function openEdit(user: UserRecord) {
    setEditing(user);
    setForm({
      email: user.email,
      displayName: user.displayName,
      groupId: String(user.groupId),
      departmentId: user.departmentId ? String(user.departmentId) : '',
      password: '',
      expireOn: user.expireOn ? user.expireOn.slice(0, 10) : '',
      isActive: user.isActive,
      canApproveProduct: user.canApproveProduct,
      canApproveCustomer: user.canApproveCustomer,
      canAddChecklist: user.canAddChecklist,
      canPrintPacking: user.canPrintPacking,
      canPrintLabel: user.canPrintLabel,
      canApproveCoa: user.canApproveCoa,
    });
    setFormError(null);
    setDialogOpen(true);
  }

  async function handleUnlock(user: UserRecord) {
    try {
      await unlockUser.mutateAsync(user.id);
      toast.success(`Unlocked ${user.displayName}`);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.detail : 'Unable to unlock account.');
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    const parsed = userBaseSchema.safeParse(form);
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'Please check required fields.');
      return;
    }

    if (!editing && form.password.length < 8) {
      setFormError('Initial password must be at least 8 characters.');
      return;
    }

    const common = {
      email: form.email.trim(),
      displayName: form.displayName.trim(),
      groupId: Number(form.groupId),
      departmentId: form.departmentId ? Number(form.departmentId) : null,
      canApproveProduct: form.canApproveProduct,
      canApproveCustomer: form.canApproveCustomer,
      canAddChecklist: form.canAddChecklist,
      canPrintPacking: form.canPrintPacking,
      canPrintLabel: form.canPrintLabel,
      canApproveCoa: form.canApproveCoa,
      isActive: form.isActive,
      expireOn: form.expireOn.trim() ? form.expireOn.trim() : null,
    };

    try {
      if (editing) {
        const payload: UserUpdatePayload = {
          ...common,
          ...(form.password.trim() ? { password: form.password } : {}),
        };
        await updateUser.mutateAsync({ id: editing.id, payload });
        toast.success('User account updated');
      } else {
        const payload: UserCreatePayload = {
          ...common,
          password: form.password,
        };
        await createUser.mutateAsync(payload);
        toast.success('User account created');
      }
      setDialogOpen(false);
    } catch (err) {
      setFormError(err instanceof ApiError ? err.detail : 'Unable to save user.');
    }
  }

  const columns = useMemo(
    () => [
      columnHelper.accessor('displayName', {
        header: 'Operator',
        cell: (info) => {
          const u = info.row.original;
          return (
            <div className="space-y-0.5">
              <p className="font-semibold text-foreground">{u.displayName}</p>
              <p className="font-mono-tabular text-xs text-muted-foreground">{u.email}</p>
            </div>
          );
        },
      }),
      columnHelper.accessor('groupName', {
        header: 'Role & Dept',
        cell: (info) => {
          const u = info.row.original;
          return (
            <div className="flex flex-wrap gap-1.5">
              <Badge variant="cyan">{u.groupName}</Badge>
              {u.departmentName && <Badge variant="secondary">{u.departmentName}</Badge>}
            </div>
          );
        },
      }),
      columnHelper.display({
        id: 'capabilities',
        header: '2-Layer Capabilities',
        cell: (info) => {
          const u = info.row.original;
          const activeCaps = CAPABILITIES.filter((cap) => u[cap.key]);
          if (activeCaps.length === 0) {
            return <span className="text-xs text-muted-foreground">Group defaults only</span>;
          }
          return (
            <div className="flex max-w-xs flex-wrap gap-1">
              {activeCaps.map((cap) => (
                <Badge key={cap.key} variant="outline" className="text-[11px]">
                  {cap.shortLabel}
                </Badge>
              ))}
            </div>
          );
        },
      }),
      columnHelper.display({
        id: 'status',
        header: 'Status',
        cell: (info) => {
          const u = info.row.original;
          const locked = isUserLocked(u);
          return (
            <div className="space-y-1">
              <div className="flex flex-wrap gap-1.5">
                <Badge variant={u.isActive ? 'success' : 'secondary'}>
                  {u.isActive ? 'Active' : 'Disabled'}
                </Badge>
                {locked && (
                  <Badge variant="destructive">
                    <Lock className="size-3" />
                    Locked
                  </Badge>
                )}
              </div>
              {u.expireOn && (
                <p className="font-mono-tabular text-[11px] text-muted-foreground">
                  Exp: {formatDate(u.expireOn)}
                </p>
              )}
            </div>
          );
        },
      }),
      columnHelper.display({
        id: 'actions',
        header: () => <span className="sr-only">Actions</span>,
        cell: (info) => {
          const u = info.row.original;
          const locked = isUserLocked(u) || u.failedLoginAttempts > 0;
          return (
            <div className="flex items-center justify-end gap-2">
              {locked && (
                <Button
                  variant="subtle"
                  size="sm"
                  onClick={() => handleUnlock(u)}
                  disabled={unlockUser.isPending}
                >
                  <Unlock className="size-3.5" />
                  Unlock
                </Button>
              )}
              <Button variant="outline" size="sm" onClick={() => openEdit(u)}>
                <Pencil className="size-3.5" />
                Edit
              </Button>
            </div>
          );
        },
      }),
    ],
    [unlockUser.isPending],
  );

  const users = usersQuery.data ?? [];
  const table = useReactTable({
    data: users,
    columns,
    getCoreRowModel: getCoreRowModel(),
  });

  const isSaving = createUser.isPending || updateUser.isPending;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Badge variant="cyan">
              <Shield className="size-3" />
              Admin Only
            </Badge>
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-foreground">
            Users &amp; 2-Layer RBAC
          </h1>
          <p className="text-sm text-muted-foreground">
            Manage operator accounts, group assignments, granular capability flags, expiry dates,
            and security lockouts.
          </p>
        </div>
        <Button onClick={openCreate}>
          <Plus className="size-4" />
          Provision User
        </Button>
      </div>

      {usersQuery.isError && (
        <div
          role="alert"
          className="rounded-xl border border-destructive/30 bg-destructive-soft px-4 py-3 text-sm text-destructive"
        >
          Unable to load users. Confirm you have Admin privileges and refresh.
        </div>
      )}

      {/* Desktop / Tablet TanStack Table (>= 640px) */}
      <div className="hidden overflow-x-auto rounded-xl border border-border bg-background sm:block">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            {table.getHeaderGroups().map((hg) => (
              <tr
                key={hg.id}
                className="border-b border-border bg-surface text-xs font-semibold uppercase tracking-wider text-muted-foreground"
              >
                {hg.headers.map((header) => (
                  <th key={header.id} className="px-4 py-3">
                    {header.isPlaceholder
                      ? null
                      : flexRender(header.column.columnDef.header, header.getContext())}
                  </th>
                ))}
              </tr>
            ))}
          </thead>
          <tbody className="divide-y divide-border">
            {usersQuery.isLoading ? (
              <tr>
                <td colSpan={columns.length} className="px-4 py-10 text-center text-muted-foreground">
                  Loading operator directory…
                </td>
              </tr>
            ) : users.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="px-4 py-10 text-center text-muted-foreground">
                  No user accounts found.
                </td>
              </tr>
            ) : (
              table.getRowModel().rows.map((row) => (
                <tr key={row.id} className="hover:bg-surface/60">
                  {row.getVisibleCells().map((cell) => (
                    <td key={cell.id} className="px-4 py-3.5 align-top">
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Mobile Stacked Cards (< 640px, iPhone Duo 382px / 385px) */}
      <div className="space-y-3 sm:hidden">
        {usersQuery.isLoading ? (
          [1, 2].map((n) => (
            <div
              key={n}
              className="h-44 animate-pulse rounded-xl border border-border bg-background"
            />
          ))
        ) : users.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center py-10 text-center">
              <Users className="size-7 text-muted-foreground" />
              <p className="mt-2 text-sm font-bold text-foreground">No users found</p>
            </CardContent>
          </Card>
        ) : (
          users.map((u) => {
            const locked = isUserLocked(u) || u.failedLoginAttempts > 0;
            const activeCaps = CAPABILITIES.filter((cap) => u[cap.key]);
            return (
              <Card key={u.id}>
                <CardContent className="space-y-3 pt-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h2 className="truncate text-base font-bold text-foreground">
                        {u.displayName}
                      </h2>
                      <p className="truncate font-mono-tabular text-xs text-muted-foreground">
                        {u.email}
                      </p>
                    </div>
                    <Badge variant={u.isActive ? 'success' : 'secondary'}>
                      {u.isActive ? 'Active' : 'Disabled'}
                    </Badge>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    <Badge variant="cyan">{u.groupName}</Badge>
                    {u.departmentName && <Badge variant="secondary">{u.departmentName}</Badge>}
                    {isUserLocked(u) && (
                      <Badge variant="destructive">
                        <Lock className="size-3" />
                        Locked
                      </Badge>
                    )}
                  </div>

                  {activeCaps.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {activeCaps.map((cap) => (
                        <Badge key={cap.key} variant="outline" className="text-[11px]">
                          {cap.shortLabel}
                        </Badge>
                      ))}
                    </div>
                  )}

                  {u.expireOn && (
                    <p className="font-mono-tabular text-xs text-muted-foreground">
                      Expires: {formatDate(u.expireOn)}
                    </p>
                  )}

                  <div className="flex flex-wrap gap-2 border-t border-border pt-3">
                    {locked && (
                      <Button
                        variant="subtle"
                        className="flex-1"
                        onClick={() => handleUnlock(u)}
                        disabled={unlockUser.isPending}
                      >
                        <Unlock className="size-4" />
                        Unlock
                      </Button>
                    )}
                    <Button variant="outline" className="flex-1" onClick={() => openEdit(u)}>
                      <Pencil className="size-4" />
                      Edit
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })
        )}
      </div>

      {/* Create / Edit User Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {editing ? `Edit User — ${editing.displayName}` : 'Provision New User'}
            </DialogTitle>
            <DialogDescription>
              Configure Layer-1 Group &amp; Department alongside Layer-2 regulatory capability
              permissions.
            </DialogDescription>
          </DialogHeader>

          {formError && (
            <div
              role="alert"
              className="mt-4 rounded-lg border border-destructive/30 bg-destructive-soft px-3.5 py-2.5 text-xs text-destructive"
            >
              {formError}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-4 space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="user-name">Full Name *</Label>
                <Input
                  id="user-name"
                  value={form.displayName}
                  onChange={(e) => setForm({ ...form, displayName: e.target.value })}
                  placeholder="Dr. Anita Sharma"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="user-email">Work Email *</Label>
                <Input
                  id="user-email"
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  placeholder="anita.sharma@sarvbiolabs.com"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="user-group">User Group (Layer 1) *</Label>
                <NativeSelect
                  id="user-group"
                  value={form.groupId}
                  onChange={(e) => setForm({ ...form, groupId: e.target.value })}
                  required
                >
                  <option value="">Select group…</option>
                  {(groupsQuery.data ?? []).map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name} ({g.code})
                    </option>
                  ))}
                </NativeSelect>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="user-dept">Department</Label>
                <NativeSelect
                  id="user-dept"
                  value={form.departmentId}
                  onChange={(e) => setForm({ ...form, departmentId: e.target.value })}
                >
                  <option value="">No department</option>
                  {(departmentsQuery.data ?? []).map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </NativeSelect>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="user-password">
                  {editing ? 'Reset Password (optional)' : 'Initial Password *'}
                </Label>
                <Input
                  id="user-password"
                  type="password"
                  autoComplete="new-password"
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  placeholder={editing ? 'Leave blank to keep current' : 'Minimum 8 characters'}
                  required={!editing}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="user-expire">Account Expiry Date</Label>
                <Input
                  id="user-expire"
                  type="date"
                  className="font-mono-tabular"
                  value={form.expireOn}
                  onChange={(e) => setForm({ ...form, expireOn: e.target.value })}
                />
              </div>
            </div>

            {/* Layer-2 Capability Toggles */}
            <div className="space-y-2.5 pt-2">
              <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Layer-2 Capability Permissions
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {CAPABILITIES.map((cap) => (
                  <label
                    key={cap.key}
                    className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border border-border bg-surface px-3.5 py-2 transition-colors hover:border-primary/40"
                  >
                    <input
                      type="checkbox"
                      checked={form[cap.key]}
                      onChange={(e) => setForm({ ...form, [cap.key]: e.target.checked })}
                      className="size-4 accent-primary"
                    />
                    <span className="text-sm font-medium text-foreground">{cap.label}</span>
                  </label>
                ))}
              </div>
            </div>

            <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border border-border bg-background px-3.5 py-2">
              <input
                type="checkbox"
                checked={form.isActive}
                onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                className="size-4 accent-primary"
              />
              <span className="text-sm font-semibold text-foreground">
                Account enabled (allow sign-in)
              </span>
            </label>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={isSaving}>
                {isSaving ? 'Saving…' : editing ? 'Save User' : 'Create User'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
