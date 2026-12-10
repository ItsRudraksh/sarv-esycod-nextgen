import { useMemo, useState, type FormEvent, type KeyboardEvent } from 'react';
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
  type SortingState,
} from '@tanstack/react-table';
import {
  AlertCircle,
  ArrowUpDown,
  CheckCircle2,
  ClipboardCheck,
  Pencil,
  Plus,
  Search,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { z } from 'zod';
import { ApiError } from '../../lib/api';
import type {
  ChecklistInputType,
  ChecklistTemplate,
  ChecklistTemplatePayload,
} from '../../lib/types';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { useChecklists, useSaveChecklist } from '../batches/batchQueries';

const INPUT_TYPE_LABELS: Record<ChecklistInputType, string> = {
  YES_NO_NA: 'Yes / No / N/A',
  DROPDOWN: 'Dropdown Select',
  MULTI_CHOICE: 'Multi-Choice Checkboxes',
};

const checklistSchema = z.object({
  name: z.string().trim().min(2, 'Checklist name is required.').max(200),
  inputType: z.enum(['YES_NO_NA', 'DROPDOWN', 'MULTI_CHOICE']),
});

interface ChecklistFormState {
  name: string;
  description: string;
  inputType: ChecklistInputType;
  options: string[];
  remarks: string;
  isActive: boolean;
}

const EMPTY_FORM: ChecklistFormState = {
  name: '',
  description: '',
  inputType: 'YES_NO_NA',
  options: [],
  remarks: '',
  isActive: true,
};

const columnHelper = createColumnHelper<ChecklistTemplate>();

export function ChecklistsPage() {
  const [activeOnly, setActiveOnly] = useState(false);
  const [search, setSearch] = useState('');
  const [sorting, setSorting] = useState<SortingState>([]);

  const checklistsQuery = useChecklists(activeOnly);
  const saveChecklist = useSaveChecklist();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<ChecklistTemplate | null>(null);
  const [form, setForm] = useState<ChecklistFormState>(EMPTY_FORM);
  const [optionInput, setOptionInput] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const list = checklistsQuery.data ?? [];
    const q = search.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        (item.description ?? '').toLowerCase().includes(q) ||
        item.inputType.toLowerCase().includes(q),
    );
  }, [checklistsQuery.data, search]);

  function openCreate() {
    setEditing(null);
    setForm(EMPTY_FORM);
    setOptionInput('');
    setFormError(null);
    setDialogOpen(true);
  }

  function openEdit(item: ChecklistTemplate) {
    setEditing(item);
    setForm({
      name: item.name,
      description: item.description ?? '',
      inputType: item.inputType,
      options: item.options ?? [],
      remarks: item.remarks ?? '',
      isActive: item.isActive,
    });
    setOptionInput('');
    setFormError(null);
    setDialogOpen(true);
  }

  function addOptionTokens(raw: string) {
    const tokens = raw
      .split(',')
      .map((t) => t.trim())
      .filter((t) => t.length > 0);
    if (tokens.length === 0) return;

    setForm((prev) => {
      const merged = [...prev.options];
      for (const token of tokens) {
        if (!merged.includes(token)) {
          merged.push(token);
        }
      }
      return { ...prev, options: merged };
    });
    setOptionInput('');
  }

  function handleOptionKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault();
      addOptionTokens(optionInput);
    }
  }

  function removeOption(target: string) {
    setForm((prev) => ({
      ...prev,
      options: prev.options.filter((opt) => opt !== target),
    }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    const parsed = checklistSchema.safeParse({
      name: form.name,
      inputType: form.inputType,
    });
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'Please check required fields.');
      return;
    }

    const needsOptions = form.inputType === 'DROPDOWN' || form.inputType === 'MULTI_CHOICE';
    const finalOptions = [...form.options];
    if (needsOptions && optionInput.trim()) {
      for (const tok of optionInput
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)) {
        if (!finalOptions.includes(tok)) finalOptions.push(tok);
      }
    }

    if (needsOptions && finalOptions.length < 2) {
      setFormError('Add at least 2 options for Dropdown or Multi-Choice checklists.');
      return;
    }

    const payload: ChecklistTemplatePayload = {
      name: form.name.trim(),
      description: form.description.trim() || null,
      inputType: form.inputType,
      options: needsOptions ? finalOptions : undefined,
      remarks: form.remarks.trim() || null,
      isActive: form.isActive,
    };

    try {
      await saveChecklist.mutateAsync({ id: editing?.id, payload });
      toast.success(editing ? 'Checklist template updated' : 'Checklist template created');
      setDialogOpen(false);
    } catch (err) {
      setFormError(err instanceof ApiError ? err.detail : 'Unable to save checklist template.');
    }
  }

  const columns = useMemo(
    () => [
      columnHelper.accessor('name', {
        header: 'Template Name',
        cell: (info) => {
          const row = info.row.original;
          return (
            <div className="max-w-md space-y-0.5">
              <p className="font-bold text-foreground">{row.name}</p>
              {row.description && (
                <p className="text-xs text-muted-foreground">{row.description}</p>
              )}
            </div>
          );
        },
      }),
      columnHelper.accessor('inputType', {
        header: 'Response Format',
        cell: (info) => {
          const row = info.row.original;
          return (
            <div className="space-y-1">
              <Badge variant="cyan">{INPUT_TYPE_LABELS[row.inputType]}</Badge>
              {row.options && row.options.length > 0 && (
                <p className="max-w-xs truncate text-[11px] text-muted-foreground">
                  {row.options.join(' · ')}
                </p>
              )}
            </div>
          );
        },
      }),
      columnHelper.accessor('isActive', {
        header: 'Status',
        cell: (info) =>
          info.getValue() ? (
            <Badge variant="success">
              <CheckCircle2 className="size-3" />
              Active
            </Badge>
          ) : (
            <Badge variant="secondary">Inactive</Badge>
          ),
      }),
      columnHelper.display({
        id: 'actions',
        header: () => <span className="sr-only">Actions</span>,
        cell: (info) => (
          <div className="flex justify-end">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => openEdit(info.row.original)}
                >
                  <Pencil className="size-3.5" />
                  Edit
                </Button>
              </TooltipTrigger>
              <TooltipContent>Edit checkpoint wording, format, or active status</TooltipContent>
            </Tooltip>
          </div>
        ),
      }),
    ],
    [],
  );

  const table = useReactTable({
    data: filtered,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });

  const needsOptions = form.inputType === 'DROPDOWN' || form.inputType === 'MULTI_CHOICE';

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <Badge variant="cyan">Quality Assurance</Badge>
          <h1 className="text-2xl font-extrabold tracking-tight text-foreground">
            QA Checklists
          </h1>
          <p className="text-sm text-muted-foreground">
            Set up standard GMP inspection questions for reviewers to complete before batch release.
          </p>
        </div>

        <Button type="button" onClick={openCreate}>
          <Plus className="size-4" />
          Add Checklist
        </Button>
      </div>

      {/* Filter Toolbar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-md">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search checklist templates…"
            aria-label="Search checklist templates"
            className="pl-10"
          />
        </div>

        <div className="flex items-center justify-between gap-4 sm:justify-end">
          <label className="flex min-h-10 cursor-pointer items-center gap-2 text-xs font-semibold text-foreground">
            <Checkbox
              checked={activeOnly}
              onCheckedChange={(checked) => setActiveOnly(checked === true)}
            />
            <span>Active templates only</span>
          </label>
          <span className="font-mono-tabular text-xs text-muted-foreground">
            {filtered.length} {filtered.length === 1 ? 'template' : 'templates'}
          </span>
        </div>
      </div>

      {checklistsQuery.isError && (
        <Alert variant="destructive">
          <AlertCircle className="size-4" />
          <AlertTitle>Couldn&apos;t load QA checklists</AlertTitle>
          <AlertDescription>
            Check your connection to the server and refresh the page.
          </AlertDescription>
        </Alert>
      )}

      {/* Desktop / Tablet TanStack Table (>= 640px) */}
      <div className="hidden overflow-x-auto rounded-xl border border-border bg-card sm:block">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            {table.getHeaderGroups().map((headerGroup) => (
              <tr
                key={headerGroup.id}
                className="border-b border-border bg-surface text-xs font-semibold uppercase tracking-wider text-muted-foreground"
              >
                {headerGroup.headers.map((header) => {
                  const canSort = header.column.getCanSort();
                  return (
                    <th key={header.id} className="px-4 py-3">
                      {header.isPlaceholder ? null : canSort ? (
                        <button
                          type="button"
                          onClick={header.column.getToggleSortingHandler()}
                          className="inline-flex items-center gap-1.5 font-semibold uppercase tracking-wider text-muted-foreground hover:text-foreground"
                        >
                          {flexRender(header.column.columnDef.header, header.getContext())}
                          <ArrowUpDown className="size-3.5" />
                        </button>
                      ) : (
                        flexRender(header.column.columnDef.header, header.getContext())
                      )}
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>
          <tbody className="divide-y divide-border">
            {checklistsQuery.isLoading ? (
              <tr>
                <td colSpan={columns.length} className="p-4">
                  <div className="space-y-2.5">
                    {[1, 2, 3, 4].map((n) => (
                      <Skeleton key={n} className="h-12 w-full rounded-lg" />
                    ))}
                  </div>
                </td>
              </tr>
            ) : table.getRowModel().rows.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="p-0">
                  <Empty className="border-0 py-12">
                    <EmptyHeader>
                      <EmptyMedia variant="icon">
                        <ClipboardCheck className="size-5" aria-hidden="true" />
                      </EmptyMedia>
                      <EmptyTitle>No checklist templates found</EmptyTitle>
                      <EmptyDescription>
                        Add a QA checklist item so reviewers can sign off on batch inspections.
                      </EmptyDescription>
                    </EmptyHeader>
                    <EmptyContent>
                      <Button type="button" size="sm" onClick={openCreate}>
                        <Plus className="size-4" />
                        Add Checklist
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
        {checklistsQuery.isLoading ? (
          [1, 2, 3].map((n) => <Skeleton key={n} className="h-32 w-full rounded-xl" />)
        ) : filtered.length === 0 ? (
          <Card>
            <CardContent className="p-0">
              <Empty className="border-0 py-10">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <ClipboardCheck className="size-5" aria-hidden="true" />
                  </EmptyMedia>
                  <EmptyTitle>No templates found</EmptyTitle>
                  <EmptyDescription>
                    Create a QA checklist template to get started.
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            </CardContent>
          </Card>
        ) : (
          filtered.map((item) => (
            <Card key={item.id}>
              <CardContent className="space-y-3 pt-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="text-sm font-bold text-foreground">{item.name}</h2>
                    {item.description && (
                      <p className="mt-0.5 text-xs text-muted-foreground">{item.description}</p>
                    )}
                  </div>
                  <Badge variant={item.isActive ? 'success' : 'secondary'} className="shrink-0">
                    {item.isActive ? 'Active' : 'Inactive'}
                  </Badge>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge variant="cyan">{INPUT_TYPE_LABELS[item.inputType]}</Badge>
                  {(item.options ?? []).map((opt) => (
                    <Badge key={opt} variant="outline" className="text-[11px]">
                      {opt}
                    </Badge>
                  ))}
                </div>

                <div className="border-t border-border pt-3">
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full"
                    onClick={() => openEdit(item)}
                  >
                    <Pencil className="size-4" />
                    Edit Template
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </div>

      {/* Create / Edit Checklist Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>
              {editing ? `Edit Checklist — ${editing.name}` : 'Add QA Checklist Template'}
            </DialogTitle>
            <DialogDescription>
              Choose how QA reviewers record inspection results for this checkpoint.
            </DialogDescription>
          </DialogHeader>

          {formError && (
            <Alert variant="destructive" className="mt-2">
              <AlertCircle className="size-4" />
              <AlertDescription>{formError}</AlertDescription>
            </Alert>
          )}

          <form onSubmit={handleSubmit} className="mt-2 space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="chk-name">Checkpoint Name *</Label>
              <Input
                id="chk-name"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Container seal integrity verified"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="chk-desc">Description / SOP Guidance</Label>
              <Textarea
                id="chk-desc"
                rows={2}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Confirm tamper-evident seal numbers match production log…"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="chk-type">Response Format *</Label>
                <Select
                  value={form.inputType}
                  onValueChange={(val) =>
                    setForm({ ...form, inputType: val as ChecklistInputType })
                  }
                >
                  <SelectTrigger id="chk-type" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="YES_NO_NA">Yes / No / N/A</SelectItem>
                    <SelectItem value="DROPDOWN">Dropdown Select</SelectItem>
                    <SelectItem value="MULTI_CHOICE">Multi-Choice Checkboxes</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="flex items-end pb-1">
                <label className="flex min-h-11 w-full cursor-pointer items-center gap-2.5 rounded-lg border border-input bg-surface px-3.5 text-sm font-medium text-foreground">
                  <Checkbox
                    checked={form.isActive}
                    onCheckedChange={(checked) =>
                      setForm({ ...form, isActive: checked === true })
                    }
                  />
                  <span>Active Template</span>
                </label>
              </div>
            </div>

            {/* Comma / Tag Options Builder */}
            {needsOptions && (
              <div className="space-y-2 rounded-xl border border-border bg-surface p-3.5">
                <Label htmlFor="chk-option-input">
                  Selectable Options * (press Enter or comma to add)
                </Label>
                <div className="flex gap-2">
                  <Input
                    id="chk-option-input"
                    value={optionInput}
                    onChange={(e) => setOptionInput(e.target.value)}
                    onKeyDown={handleOptionKeyDown}
                    placeholder="e.g. Pass, Conditional, Re-inspect"
                  />
                  <Button
                    type="button"
                    variant="subtle"
                    onClick={() => addOptionTokens(optionInput)}
                  >
                    Add
                  </Button>
                </div>

                {form.options.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {form.options.map((opt) => (
                      <span
                        key={opt}
                        className="inline-flex items-center gap-1 rounded-md border border-sarv-cyan/40 bg-sarv-cyan-soft px-2.5 py-1 text-xs font-semibold text-primary"
                      >
                        <span>{opt}</span>
                        <button
                          type="button"
                          onClick={() => removeOption(opt)}
                          aria-label={`Remove option ${opt}`}
                          className="rounded hover:text-destructive"
                        >
                          <X className="size-3.5" />
                        </button>
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    No options added yet. Add at least 2 options.
                  </p>
                )}
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="chk-remarks">Remarks</Label>
              <Input
                id="chk-remarks"
                value={form.remarks}
                onChange={(e) => setForm({ ...form, remarks: e.target.value })}
                placeholder="SOP reference number or notes"
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saveChecklist.isPending}>
                {saveChecklist.isPending
                  ? 'Saving…'
                  : editing
                    ? 'Save Changes'
                    : 'Create Checklist'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
