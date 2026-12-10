import { useMemo, useState, type FormEvent } from "react";
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  useReactTable,
} from "@tanstack/react-table";
import { AlertCircle, Lock, Pencil, Plus, Shield, Unlock, Users } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import { ApiError } from "../../lib/api";
import type { UserCreatePayload, UserRecord, UserUpdatePayload } from "../../lib/types";
import { formatDate } from "../../lib/utils";
import { Alert, AlertDescription } from "../../components/ui/alert";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import { Card, CardContent } from "../../components/ui/card";
import { Checkbox } from "../../components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../../components/ui/dialog";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "../../components/ui/empty";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../components/ui/select";
import { Skeleton } from "../../components/ui/skeleton";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "../../components/ui/tooltip";
import {
  useCreateUser,
  useDepartments,
  useUnlockUser,
  useUpdateUser,
  useUserGroups,
  useUsers,
} from "../master-data/masterDataQueries";

const NONE_DEPT = "__none__";

interface CapabilityDef {
  key:
    | "canApproveProduct"
    | "canApproveCustomer"
    | "canAddChecklist"
    | "canPrintPacking"
    | "canPrintLabel"
    | "canApproveCoa";
  label: string;
  shortLabel: string;
}

const CAPABILITIES: CapabilityDef[] = [
  { key: "canApproveProduct", label: "Approve Products", shortLabel: "Approve Prod" },
  { key: "canApproveCustomer", label: "Approve Customers", shortLabel: "Approve Cust" },
  { key: "canAddChecklist", label: "Add QA Checklists", shortLabel: "QA Checklist" },
  { key: "canPrintPacking", label: "Print Packing Slips", shortLabel: "Print Packing" },
  { key: "canPrintLabel", label: "Print Container Labels", shortLabel: "Print Label" },
  { key: "canApproveCoa", label: "Approve CoA", shortLabel: "Approve CoA" },
];

const userBaseSchema = z.object({
  email: z.string().trim().email("Enter a valid work email."),
  displayName: z.string().trim().min(2, "Full name is required."),
  groupId: z.string().min(1, "Select a role."),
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
  email: "",
  displayName: "",
  groupId: "",
  departmentId: "",
  password: "",
  expireOn: "",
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
      groupId: groupsQuery.data?.[2]?.id
        ? String(groupsQuery.data[2].id)
        : groupsQuery.data?.[0]?.id
          ? String(groupsQuery.data[0].id)
          : "",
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
      departmentId: user.departmentId ? String(user.departmentId) : "",
      password: "",
      expireOn: user.expireOn ? user.expireOn.slice(0, 10) : "",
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
      toast.error(err instanceof ApiError ? err.detail : "Could not unlock account.");
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    const parsed = userBaseSchema.safeParse(form);
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? "Please check required fields.");
      return;
    }

    if (!editing && form.password.length < 8) {
      setFormError("Initial password must be at least 8 characters.");
      return;
    }

    const common = {
      email: form.email.trim(),
      displayName: form.displayName.trim(),
      groupId: Number(form.groupId),
      departmentId:
        form.departmentId && form.departmentId !== NONE_DEPT ? Number(form.departmentId) : null,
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
        toast.success("User account updated");
      } else {
        const payload: UserCreatePayload = {
          ...common,
          password: form.password,
        };
        await createUser.mutateAsync(payload);
        toast.success("User account created");
      }
      setDialogOpen(false);
    } catch (err) {
      setFormError(err instanceof ApiError ? err.detail : "Could not save user.");
    }
  }

  const columns = useMemo(
    () => [
      columnHelper.accessor("displayName", {
        header: "Staff Member",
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
      columnHelper.accessor("groupName", {
        header: "Role & Dept",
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
        id: "capabilities",
        header: "Special Permissions",
        cell: (info) => {
          const u = info.row.original;
          const activeCaps = CAPABILITIES.filter((cap) => u[cap.key]);
          if (activeCaps.length === 0) {
            return <span className="text-xs text-muted-foreground">Role defaults</span>;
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
        id: "status",
        header: "Status",
        cell: (info) => {
          const u = info.row.original;
          const locked = isUserLocked(u);
          return (
            <div className="space-y-1">
              <div className="flex flex-wrap gap-1.5">
                <Badge variant={u.isActive ? "success" : "secondary"}>
                  {u.isActive ? "Active" : "Disabled"}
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
        id: "actions",
        header: () => <span className="sr-only">Actions</span>,
        cell: (info) => {
          const u = info.row.original;
          const locked = isUserLocked(u) || u.failedLoginAttempts > 0;
          return (
            <div className="flex items-center justify-end gap-2">
              {locked && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="subtle"
                      size="sm"
                      onClick={() => handleUnlock(u)}
                      disabled={unlockUser.isPending}
                    >
                      <Unlock className="size-3.5" />
                      Unlock
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>Clear failed login lockout</TooltipContent>
                </Tooltip>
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
            Users &amp; Access
          </h1>
          <p className="text-sm text-muted-foreground">
            Manage staff accounts, roles, special permissions, and account lockouts.
          </p>
        </div>
        <Button onClick={openCreate}>
          <Plus className="size-4" />
          Add User
        </Button>
      </div>

      {usersQuery.isError && (
        <Alert variant="destructive">
          <AlertCircle className="size-4" aria-hidden="true" />
          <AlertDescription>
            Could not load users. Make sure you have Admin access and refresh.
          </AlertDescription>
        </Alert>
      )}

      {/* Desktop / Tablet TanStack Table (>= 640px) */}
      <div className="hidden overflow-x-auto rounded-xl border border-border bg-card sm:block">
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
              Array.from({ length: 4 }).map((_, idx) => (
                <tr key={idx}>
                  <td colSpan={columns.length} className="px-4 py-3">
                    <Skeleton className="h-9 w-full rounded-md" />
                  </td>
                </tr>
              ))
            ) : users.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="px-4 py-10">
                  <Empty>
                    <EmptyHeader>
                      <EmptyMedia variant="icon">
                        <Users className="size-5" />
                      </EmptyMedia>
                      <EmptyTitle>No user accounts found</EmptyTitle>
                      <EmptyDescription>
                        Add staff accounts to grant access to ESYCOD.
                      </EmptyDescription>
                    </EmptyHeader>
                    <EmptyContent>
                      <Button onClick={openCreate}>
                        <Plus className="size-4" />
                        Add User
                      </Button>
                    </EmptyContent>
                  </Empty>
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

      {/* Mobile Stacked Cards (< 640px) */}
      <div className="space-y-3 sm:hidden">
        {usersQuery.isLoading ? (
          [1, 2].map((n) => <Skeleton key={n} className="h-44 w-full rounded-xl" />)
        ) : users.length === 0 ? (
          <Empty className="border bg-card">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <Users className="size-5" />
              </EmptyMedia>
              <EmptyTitle>No users found</EmptyTitle>
            </EmptyHeader>
          </Empty>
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
                    <Badge variant={u.isActive ? "success" : "secondary"}>
                      {u.isActive ? "Active" : "Disabled"}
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
        <DialogContent className="max-h-[90dvh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {editing ? `Edit User — ${editing.displayName}` : "Add New User"}
            </DialogTitle>
            <DialogDescription>
              Assign a role, department, and any extra approval or printing permissions.
            </DialogDescription>
          </DialogHeader>

          {formError && (
            <Alert variant="destructive">
              <AlertCircle className="size-4" aria-hidden="true" />
              <AlertDescription>{formError}</AlertDescription>
            </Alert>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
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
                <Label htmlFor="user-group">Role *</Label>
                <Select
                  value={form.groupId}
                  onValueChange={(val) => setForm({ ...form, groupId: val })}
                >
                  <SelectTrigger id="user-group" className="w-full">
                    <SelectValue placeholder="Select role…" />
                  </SelectTrigger>
                  <SelectContent>
                    {(groupsQuery.data ?? []).map((g) => (
                      <SelectItem key={g.id} value={String(g.id)}>
                        {g.name} ({g.code})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="user-dept">Department</Label>
                <Select
                  value={form.departmentId || NONE_DEPT}
                  onValueChange={(val) =>
                    setForm({ ...form, departmentId: val === NONE_DEPT ? "" : val })
                  }
                >
                  <SelectTrigger id="user-dept" className="w-full">
                    <SelectValue placeholder="No department" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE_DEPT}>No department</SelectItem>
                    {(departmentsQuery.data ?? []).map((d) => (
                      <SelectItem key={d.id} value={String(d.id)}>
                        {d.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="user-password">
                  {editing ? "Reset Password (optional)" : "Initial Password *"}
                </Label>
                <Input
                  id="user-password"
                  type="password"
                  autoComplete="new-password"
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  placeholder={editing ? "Leave blank to keep current" : "Minimum 8 characters"}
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

            {/* Special Permissions */}
            <div className="space-y-2.5 pt-2">
              <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Special Permissions
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {CAPABILITIES.map((cap) => (
                  <label
                    key={cap.key}
                    className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border border-border bg-surface px-3.5 py-2 transition-colors hover:border-primary/40"
                  >
                    <Checkbox
                      checked={form[cap.key]}
                      onCheckedChange={(checked) =>
                        setForm({ ...form, [cap.key]: checked === true })
                      }
                    />
                    <span className="text-sm font-medium text-foreground">{cap.label}</span>
                  </label>
                ))}
              </div>
            </div>

            <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border border-border bg-background px-3.5 py-2">
              <Checkbox
                checked={form.isActive}
                onCheckedChange={(checked) =>
                  setForm({ ...form, isActive: checked === true })
                }
              />
              <span className="text-sm font-semibold text-foreground">
                Account active (allow sign-in)
              </span>
            </label>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={isSaving}>
                {isSaving ? "Saving…" : editing ? "Save User" : "Add User"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
