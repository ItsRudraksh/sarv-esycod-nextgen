import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
  type SortingState,
} from '@tanstack/react-table';
import {
  ArrowUpDown,
  CheckCircle2,
  Clock,
  Package,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { toast } from 'sonner';
import { z } from 'zod';
import { ApiError } from '../../lib/api';
import type { Product, ProductPayload } from '../../lib/types';
import { formatDate } from '../../lib/utils';
import { useCurrentUser } from '../auth/authQueries';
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
import { Input, NativeSelect, Textarea } from '../../components/ui/input';
import { Label } from '../../components/ui/label';
import {
  useApproveProduct,
  useCategories,
  useManufacturers,
  useProducts,
  useProductTypes,
  useSaveProduct,
  useUoms,
} from './masterDataQueries';

const productSchema = z.object({
  code: z.string().trim().min(2, 'Product code is required.').max(64),
  name: z.string().trim().min(2, 'Product name is required.').max(255),
  typeId: z.string(),
  categoryId: z.string(),
  uomId: z.string(),
  manufacturerId: z.string(),
  casNo: z.string().trim().optional(),
  ndcNo: z.string().trim().optional(),
  drugLicNo: z.string().trim().optional(),
  market: z.string().trim().optional(),
  revisionNo: z.string().trim().optional(),
  storage: z.string().trim().optional(),
  remarks: z.string().trim().optional(),
});

interface ProductFormState {
  code: string;
  name: string;
  typeId: string;
  categoryId: string;
  uomId: string;
  manufacturerId: string;
  casNo: string;
  ndcNo: string;
  drugLicNo: string;
  market: string;
  revisionNo: string;
  storage: string;
  remarks: string;
}

const EMPTY_FORM: ProductFormState = {
  code: '',
  name: '',
  typeId: '',
  categoryId: '',
  uomId: '',
  manufacturerId: '',
  casNo: '',
  ndcNo: '',
  drugLicNo: '',
  market: '',
  revisionNo: '',
  storage: '',
  remarks: '',
};

function toNull(value: string): string | null {
  const t = value.trim();
  return t.length > 0 ? t : null;
}

function toIdOrNull(value: string): number | null {
  if (!value) return null;
  const num = Number(value);
  return Number.isFinite(num) && num > 0 ? num : null;
}

const columnHelper = createColumnHelper<Product>();

export function ProductsPage() {
  const { data: currentUser } = useCurrentUser();
  const canApprove = Boolean(
    currentUser && (currentUser.canApproveProduct || currentUser.groupCode === 'ADMIN'),
  );

  const [rawSearch, setRawSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [sorting, setSorting] = useState<SortingState>([]);

  useEffect(() => {
    const handle = window.setTimeout(() => setDebouncedSearch(rawSearch), 250);
    return () => window.clearTimeout(handle);
  }, [rawSearch]);

  const productsQuery = useProducts(debouncedSearch);
  const categoriesQuery = useCategories();
  const typesQuery = useProductTypes();
  const uomsQuery = useUoms();
  const manufacturersQuery = useManufacturers();

  const saveProduct = useSaveProduct();
  const approveProduct = useApproveProduct();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [form, setForm] = useState<ProductFormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);

  function openCreate() {
    setEditing(null);
    setForm({
      ...EMPTY_FORM,
      manufacturerId: manufacturersQuery.data?.[0]?.id
        ? String(manufacturersQuery.data[0].id)
        : '',
    });
    setFormError(null);
    setDialogOpen(true);
  }

  function openEdit(product: Product) {
    setEditing(product);
    setForm({
      code: product.code,
      name: product.name,
      typeId: product.typeId ? String(product.typeId) : '',
      categoryId: product.categoryId ? String(product.categoryId) : '',
      uomId: product.uomId ? String(product.uomId) : '',
      manufacturerId: product.manufacturerId ? String(product.manufacturerId) : '',
      casNo: product.casNo ?? '',
      ndcNo: product.ndcNo ?? '',
      drugLicNo: product.drugLicNo ?? '',
      market: product.market ?? '',
      revisionNo: product.revisionNo ?? '',
      storage: product.storage ?? '',
      remarks: product.remarks ?? '',
    });
    setFormError(null);
    setDialogOpen(true);
  }

  async function handleApprove(product: Product) {
    try {
      await approveProduct.mutateAsync(product.id);
      toast.success(`Approved ${product.code}`);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.detail : 'Unable to approve product.');
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    const parsed = productSchema.safeParse(form);
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'Please check required fields.');
      return;
    }

    const payload: ProductPayload = {
      code: form.code.trim(),
      name: form.name.trim(),
      typeId: toIdOrNull(form.typeId),
      categoryId: toIdOrNull(form.categoryId),
      uomId: toIdOrNull(form.uomId),
      manufacturerId: toIdOrNull(form.manufacturerId),
      casNo: toNull(form.casNo),
      ndcNo: toNull(form.ndcNo),
      drugLicNo: toNull(form.drugLicNo),
      market: toNull(form.market),
      revisionNo: toNull(form.revisionNo),
      storage: toNull(form.storage),
      remarks: toNull(form.remarks),
    };

    try {
      await saveProduct.mutateAsync({ id: editing?.id, payload });
      toast.success(editing ? 'Product updated' : 'Product created with UPIC');
      setDialogOpen(false);
    } catch (err) {
      setFormError(err instanceof ApiError ? err.detail : 'Unable to save product.');
    }
  }

  const columns = useMemo(
    () => [
      columnHelper.accessor('code', {
        header: 'Code / UPIC',
        cell: (info) => {
          const row = info.row.original;
          return (
            <div className="space-y-0.5">
              <p className="font-mono-tabular text-sm font-bold text-foreground">{row.code}</p>
              <p
                className="font-mono-tabular text-[11px] text-primary"
                title="19-character Unique Product Identification Code"
              >
                {row.upic || 'Pending UPIC'}
              </p>
            </div>
          );
        },
      }),
      columnHelper.accessor('name', {
        header: 'Product Name',
        cell: (info) => {
          const row = info.row.original;
          return (
            <div className="max-w-xs space-y-0.5">
              <p className="font-semibold text-foreground">{row.name}</p>
              <p className="truncate text-xs text-muted-foreground">
                {[row.categoryName, row.typeName, row.uomCode].filter(Boolean).join(' · ') || '—'}
              </p>
            </div>
          );
        },
      }),
      columnHelper.accessor('manufacturerName', {
        header: 'Regulatory / Site',
        cell: (info) => {
          const row = info.row.original;
          return (
            <div className="space-y-0.5 text-xs">
              <p className="font-medium text-foreground">{row.manufacturerName || '—'}</p>
              <p className="font-mono-tabular text-muted-foreground">
                {row.casNo ? `CAS ${row.casNo}` : 'CAS —'}
                {row.drugLicNo ? ` · ${row.drugLicNo}` : ''}
              </p>
            </div>
          );
        },
      }),
      columnHelper.accessor('approvedOn', {
        header: 'QA Approval',
        cell: (info) => {
          const row = info.row.original;
          if (row.approvedOn) {
            return (
              <div className="space-y-1">
                <Badge variant="success">
                  <CheckCircle2 className="size-3" />
                  Approved
                </Badge>
                <p className="text-[11px] text-muted-foreground">
                  {row.approvedByName || 'QA'} · {formatDate(row.approvedOn)}
                </p>
              </div>
            );
          }
          return (
            <Badge variant="warning">
              <Clock className="size-3" />
              Pending QA
            </Badge>
          );
        },
      }),
      columnHelper.display({
        id: 'actions',
        header: () => <span className="sr-only">Actions</span>,
        cell: (info) => {
          const row = info.row.original;
          return (
            <div className="flex items-center justify-end gap-2">
              {canApprove && !row.approvedOn && (
                <Button
                  variant="subtle"
                  size="sm"
                  onClick={() => handleApprove(row)}
                  disabled={approveProduct.isPending}
                >
                  <ShieldCheck className="size-3.5" />
                  Approve
                </Button>
              )}
              <Button variant="outline" size="sm" onClick={() => openEdit(row)}>
                <Pencil className="size-3.5" />
                Edit
              </Button>
            </div>
          );
        },
      }),
    ],
    [canApprove, approveProduct.isPending],
  );

  const products = productsQuery.data ?? [];

  const table = useReactTable({
    data: products,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });

  return (
    <div className="@container space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl font-extrabold tracking-tight text-foreground">
            Product Master
          </h1>
          <p className="text-sm text-muted-foreground">
            Controlled API &amp; phytochemical product catalog with auto-generated 19-char UPICs
            and QA approval gates.
          </p>
        </div>
        <Button onClick={openCreate}>
          <Plus className="size-4" />
          Add Product
        </Button>
      </div>

      {/* Search Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-md">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={rawSearch}
            onChange={(e) => setRawSearch(e.target.value)}
            placeholder="Search by code, product name, UPIC, or CAS…"
            aria-label="Search products"
            className="pl-10"
          />
        </div>
        <p className="font-mono-tabular text-xs text-muted-foreground">
          {products.length} {products.length === 1 ? 'product' : 'products'}
        </p>
      </div>

      {productsQuery.isError && (
        <div
          role="alert"
          className="rounded-xl border border-destructive/30 bg-destructive-soft px-4 py-3 text-sm text-destructive"
        >
          Unable to load products. Please refresh and verify API connectivity.
        </div>
      )}

      {/* Desktop / Tablet TanStack Table (>= 640px) */}
      <div className="hidden overflow-x-auto rounded-xl border border-border bg-background sm:block">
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
            {productsQuery.isLoading ? (
              <tr>
                <td colSpan={columns.length} className="px-4 py-10 text-center text-muted-foreground">
                  Loading product master…
                </td>
              </tr>
            ) : table.getRowModel().rows.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="px-4 py-12 text-center text-muted-foreground">
                  No products match your search criteria.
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
        {productsQuery.isLoading ? (
          [1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-40 animate-pulse rounded-xl border border-border bg-background"
            />
          ))
        ) : products.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center py-10 text-center">
              <Package className="size-7 text-muted-foreground" />
              <p className="mt-2 text-sm font-bold text-foreground">No products found</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Try clearing your search or create a new product.
              </p>
            </CardContent>
          </Card>
        ) : (
          products.map((item) => (
            <Card key={item.id}>
              <CardContent className="space-y-3 pt-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-mono-tabular text-xs font-bold text-primary">{item.code}</p>
                    <h2 className="mt-0.5 text-base font-bold leading-snug text-foreground">
                      {item.name}
                    </h2>
                  </div>
                  {item.approvedOn ? (
                    <Badge variant="success" className="shrink-0">
                      Approved
                    </Badge>
                  ) : (
                    <Badge variant="warning" className="shrink-0">
                      Pending QA
                    </Badge>
                  )}
                </div>

                <div className="rounded-lg border border-border bg-surface px-3 py-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    19-Char UPIC
                  </p>
                  <p className="mt-0.5 break-all font-mono-tabular text-xs font-semibold text-foreground">
                    {item.upic || 'Auto-assigned on save'}
                  </p>
                </div>

                <dl className="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <dt className="text-muted-foreground">Category</dt>
                    <dd className="font-medium text-foreground">{item.categoryName || '—'}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Type / UOM</dt>
                    <dd className="font-medium text-foreground">
                      {[item.typeName, item.uomCode].filter(Boolean).join(' · ') || '—'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">CAS No.</dt>
                    <dd className="font-mono-tabular font-medium text-foreground">
                      {item.casNo || '—'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Market</dt>
                    <dd className="font-medium text-foreground">{item.market || '—'}</dd>
                  </div>
                </dl>

                {item.approvedOn && (
                  <p className="text-[11px] text-muted-foreground">
                    Approved by {item.approvedByName || 'QA'} on {formatDate(item.approvedOn)}
                  </p>
                )}

                <div className="flex flex-wrap gap-2 border-t border-border pt-3">
                  {canApprove && !item.approvedOn && (
                    <Button
                      variant="subtle"
                      className="flex-1"
                      onClick={() => handleApprove(item)}
                      disabled={approveProduct.isPending}
                    >
                      <ShieldCheck className="size-4" />
                      Approve Product
                    </Button>
                  )}
                  <Button variant="outline" className="flex-1" onClick={() => openEdit(item)}>
                    <Pencil className="size-4" />
                    Edit
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </div>

      {/* Create / Edit Product Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editing ? `Edit Product — ${editing.code}` : 'Add Product'}</DialogTitle>
            <DialogDescription>
              {editing?.upic ? (
                <span>
                  Assigned UPIC:{' '}
                  <span className="font-mono-tabular font-semibold text-primary">
                    {editing.upic}
                  </span>
                </span>
              ) : (
                'A 19-character GS1-aligned UPIC is automatically generated by the backend upon creation.'
              )}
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
                <Label htmlFor="prod-code">Product Code *</Label>
                <Input
                  id="prod-code"
                  className="font-mono-tabular uppercase"
                  value={form.code}
                  onChange={(e) => setForm({ ...form, code: e.target.value })}
                  placeholder="SB-API-001"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="prod-rev">Revision No.</Label>
                <Input
                  id="prod-rev"
                  className="font-mono-tabular"
                  value={form.revisionNo}
                  onChange={(e) => setForm({ ...form, revisionNo: e.target.value })}
                  placeholder="01"
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="prod-name">Product Name *</Label>
                <Input
                  id="prod-name"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Paclitaxel USP / Ph. Eur."
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="prod-mfr">Manufacturer</Label>
                <NativeSelect
                  id="prod-mfr"
                  value={form.manufacturerId}
                  onChange={(e) => setForm({ ...form, manufacturerId: e.target.value })}
                >
                  <option value="">Select manufacturer…</option>
                  {(manufacturersQuery.data ?? []).map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </NativeSelect>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="prod-category">Category</Label>
                <NativeSelect
                  id="prod-category"
                  value={form.categoryId}
                  onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
                >
                  <option value="">Select category…</option>
                  {(categoriesQuery.data ?? []).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </NativeSelect>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="prod-type">Product Type</Label>
                <NativeSelect
                  id="prod-type"
                  value={form.typeId}
                  onChange={(e) => setForm({ ...form, typeId: e.target.value })}
                >
                  <option value="">Select product type…</option>
                  {(typesQuery.data ?? []).map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                      {t.brandName ? ` (${t.brandName})` : ''}
                    </option>
                  ))}
                </NativeSelect>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="prod-uom">Primary UOM</Label>
                <NativeSelect
                  id="prod-uom"
                  value={form.uomId}
                  onChange={(e) => setForm({ ...form, uomId: e.target.value })}
                >
                  <option value="">Select UOM…</option>
                  {(uomsQuery.data ?? []).map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.code}
                      {u.description ? ` — ${u.description}` : ''}
                    </option>
                  ))}
                </NativeSelect>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="prod-cas">CAS No.</Label>
                <Input
                  id="prod-cas"
                  className="font-mono-tabular"
                  value={form.casNo}
                  onChange={(e) => setForm({ ...form, casNo: e.target.value })}
                  placeholder="33069-62-4"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="prod-ndc">NDC No.</Label>
                <Input
                  id="prod-ndc"
                  className="font-mono-tabular"
                  value={form.ndcNo}
                  onChange={(e) => setForm({ ...form, ndcNo: e.target.value })}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="prod-lic">Drug Licence No.</Label>
                <Input
                  id="prod-lic"
                  className="font-mono-tabular"
                  value={form.drugLicNo}
                  onChange={(e) => setForm({ ...form, drugLicNo: e.target.value })}
                  placeholder="S-MNB/08/07"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="prod-market">Target Market</Label>
                <Input
                  id="prod-market"
                  value={form.market}
                  onChange={(e) => setForm({ ...form, market: e.target.value })}
                  placeholder="EU / US / Domestic"
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="prod-storage">Storage Conditions</Label>
                <Input
                  id="prod-storage"
                  value={form.storage}
                  onChange={(e) => setForm({ ...form, storage: e.target.value })}
                  placeholder="Store in a cool, dry place protected from light (2–8°C)"
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="prod-remarks">Remarks</Label>
                <Textarea
                  id="prod-remarks"
                  value={form.remarks}
                  onChange={(e) => setForm({ ...form, remarks: e.target.value })}
                  rows={2}
                />
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saveProduct.isPending}>
                {saveProduct.isPending
                  ? 'Saving…'
                  : editing
                    ? 'Save Changes'
                    : 'Create Product'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
