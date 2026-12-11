import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
  type SortingState,
} from "@tanstack/react-table";
import {
  AlertCircle,
  ArrowUpDown,
  CheckCircle2,
  Clock,
  Package,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import { ApiError } from "../../lib/api";
import type { Product, ProductPayload } from "../../lib/types";
import { formatDate } from "../../lib/utils";
import { useCurrentUser } from "../auth/authQueries";
import { Alert, AlertDescription } from "../../components/ui/alert";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import { Card, CardContent } from "../../components/ui/card";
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
import { Textarea } from "../../components/ui/textarea";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "../../components/ui/tooltip";
import {
  useApproveProduct,
  useCategories,
  useManufacturers,
  useProducts,
  useProductTypes,
  useSaveProduct,
  useUoms,
} from "./masterDataQueries";

const NONE_VALUE = "__none__";

const productSchema = z.object({
  code: z.string().trim().min(2, "Product code is required.").max(64),
  name: z.string().trim().min(2, "Product name is required.").max(255),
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
  code: "",
  name: "",
  typeId: "",
  categoryId: "",
  uomId: "",
  manufacturerId: "",
  casNo: "",
  ndcNo: "",
  drugLicNo: "",
  market: "",
  revisionNo: "",
  storage: "",
  remarks: "",
};

function toNull(value: string): string | null {
  const t = value.trim();
  return t.length > 0 ? t : null;
}

function toIdOrNull(value: string): number | null {
  if (!value || value === NONE_VALUE) return null;
  const num = Number(value);
  return Number.isFinite(num) && num > 0 ? num : null;
}

const columnHelper = createColumnHelper<Product>();

export function ProductsPage() {
  const { data: currentUser } = useCurrentUser();
  const canApprove = Boolean(
    currentUser && (currentUser.canApproveProduct || currentUser.groupCode === "ADMIN"),
  );

  const [rawSearch, setRawSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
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
        : "",
    });
    setFormError(null);
    setDialogOpen(true);
  }

  function openEdit(product: Product) {
    setEditing(product);
    setForm({
      code: product.code,
      name: product.name,
      typeId: product.typeId ? String(product.typeId) : "",
      categoryId: product.categoryId ? String(product.categoryId) : "",
      uomId: product.uomId ? String(product.uomId) : "",
      manufacturerId: product.manufacturerId ? String(product.manufacturerId) : "",
      casNo: product.casNo ?? "",
      ndcNo: product.ndcNo ?? "",
      drugLicNo: product.drugLicNo ?? "",
      market: product.market ?? "",
      revisionNo: product.revisionNo ?? "",
      storage: product.storage ?? "",
      remarks: product.remarks ?? "",
    });
    setFormError(null);
    setDialogOpen(true);
  }

  async function handleApprove(product: Product) {
    try {
      await approveProduct.mutateAsync(product.id);
      toast.success(`Approved ${product.code}`);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.detail : "Could not approve product.");
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    const parsed = productSchema.safeParse(form);
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? "Please check required fields.");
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
      toast.success(editing ? "Product updated" : "Product added");
      setDialogOpen(false);
    } catch (err) {
      setFormError(err instanceof ApiError ? err.detail : "Could not save product.");
    }
  }

  const columns = useMemo(
    () => [
      columnHelper.accessor("code", {
        header: "Code / UPIC",
        cell: (info) => {
          const row = info.row.original;
          return (
            <div className="space-y-0.5">
              <p className="font-mono-tabular text-sm font-bold text-foreground">{row.code}</p>
              <Tooltip>
                <TooltipTrigger asChild>
                  <p className="w-fit font-mono-tabular text-[11px] text-primary">
                    {row.upic || "Assigned on save"}
                  </p>
                </TooltipTrigger>
                <TooltipContent>Unique Product Identification Code (19 characters)</TooltipContent>
              </Tooltip>
            </div>
          );
        },
      }),
      columnHelper.accessor("name", {
        header: "Product Name",
        cell: (info) => {
          const row = info.row.original;
          return (
            <div className="max-w-xs space-y-0.5">
              <p className="font-semibold text-foreground">{row.name}</p>
              <p className="truncate text-xs text-muted-foreground">
                {[row.categoryName, row.typeName, row.uomCode].filter(Boolean).join(" · ") || "—"}
              </p>
            </div>
          );
        },
      }),
      columnHelper.accessor("manufacturerName", {
        header: "Site & Licence",
        cell: (info) => {
          const row = info.row.original;
          return (
            <div className="space-y-0.5 text-xs">
              <p className="font-medium text-foreground">{row.manufacturerName || "—"}</p>
              <p className="font-mono-tabular text-muted-foreground">
                {row.casNo ? `CAS ${row.casNo}` : "CAS —"}
                {row.drugLicNo ? ` · ${row.drugLicNo}` : ""}
              </p>
            </div>
          );
        },
      }),
      columnHelper.accessor("approvedOn", {
        header: "QA Status",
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
                  {row.approvedByName || "QA"} · {formatDate(row.approvedOn)}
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
        id: "actions",
        header: () => <span className="sr-only">Actions</span>,
        cell: (info) => {
          const row = info.row.original;
          return (
            <div className="flex items-center justify-end gap-2">
              {canApprove && !row.approvedOn && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="subtle"
                      size="sm"
                      onClick={() => handleApprove(row)}
                      disabled={approveProduct.isPending}
                    >
                      <ShieldCheck className="size-3.5" />
                      Approve
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>Approve product for batch production</TooltipContent>
                </Tooltip>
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
    <div className="@container min-w-0 space-y-6 overflow-x-hidden">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl font-extrabold tracking-tight text-foreground">
            Products
          </h1>
          <p className="text-sm text-muted-foreground">
            Active ingredients and formulations, product codes (UPIC), and QA approval status.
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
          {products.length} {products.length === 1 ? "product" : "products"}
        </p>
      </div>

      {productsQuery.isError && (
        <Alert variant="destructive">
          <AlertCircle className="size-4" aria-hidden="true" />
          <AlertDescription>
            Could not load products. Refresh the page and try again.
          </AlertDescription>
        </Alert>
      )}

      {/* Desktop / Tablet TanStack Table (>= 640px) */}
      <div className="hidden max-w-full overflow-x-auto rounded-xl border border-border bg-card sm:block">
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
                    <th key={header.id} className="px-3 py-3 lg:px-4">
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
              Array.from({ length: 4 }).map((_, idx) => (
                <tr key={idx}>
                  <td colSpan={columns.length} className="px-4 py-3">
                    <Skeleton className="h-9 w-full rounded-md" />
                  </td>
                </tr>
              ))
            ) : table.getRowModel().rows.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="px-4 py-10">
                  <Empty>
                    <EmptyHeader>
                      <EmptyMedia variant="icon">
                        <Package className="size-5" />
                      </EmptyMedia>
                      <EmptyTitle>No products found</EmptyTitle>
                      <EmptyDescription>
                        {rawSearch
                          ? "Try a different search term or clear your search."
                          : "Add your first product to begin creating batches."}
                      </EmptyDescription>
                    </EmptyHeader>
                    {!rawSearch && (
                      <EmptyContent>
                        <Button onClick={openCreate}>
                          <Plus className="size-4" />
                          Add Product
                        </Button>
                      </EmptyContent>
                    )}
                  </Empty>
                </td>
              </tr>
            ) : (
              table.getRowModel().rows.map((row) => (
                <tr key={row.id} className="hover:bg-surface/60">
                  {row.getVisibleCells().map((cell) => (
                    <td key={cell.id} className="px-3 py-3.5 align-top lg:px-4">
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
        {productsQuery.isLoading ? (
          [1, 2, 3].map((n) => <Skeleton key={n} className="h-40 w-full rounded-xl" />)
        ) : products.length === 0 ? (
          <Empty className="border bg-card">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <Package className="size-5" />
              </EmptyMedia>
              <EmptyTitle>No products found</EmptyTitle>
              <EmptyDescription>
                Try clearing your search or add a new product.
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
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
                    Product Code (UPIC)
                  </p>
                  <p className="mt-0.5 break-all font-mono-tabular text-xs font-semibold text-foreground">
                    {item.upic || "Assigned on save"}
                  </p>
                </div>

                <dl className="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <dt className="text-muted-foreground">Category</dt>
                    <dd className="font-medium text-foreground">{item.categoryName || "—"}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Type / Unit</dt>
                    <dd className="font-medium text-foreground">
                      {[item.typeName, item.uomCode].filter(Boolean).join(" · ") || "—"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">CAS No.</dt>
                    <dd className="font-mono-tabular font-medium text-foreground">
                      {item.casNo || "—"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Market</dt>
                    <dd className="font-medium text-foreground">{item.market || "—"}</dd>
                  </div>
                </dl>

                {item.approvedOn && (
                  <p className="text-[11px] text-muted-foreground">
                    Approved by {item.approvedByName || "QA"} on {formatDate(item.approvedOn)}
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
                      Approve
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
        <DialogContent className="max-h-[90dvh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? `Edit Product — ${editing.code}` : "Add Product"}</DialogTitle>
            <DialogDescription>
              {editing?.upic ? (
                <span>
                  Assigned UPIC:{" "}
                  <span className="font-mono-tabular font-semibold text-primary">
                    {editing.upic}
                  </span>
                </span>
              ) : (
                "A unique 19-character product code (UPIC) is generated automatically when you save."
              )}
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
                <Select
                  value={form.manufacturerId || NONE_VALUE}
                  onValueChange={(val) =>
                    setForm({ ...form, manufacturerId: val === NONE_VALUE ? "" : val })
                  }
                >
                  <SelectTrigger id="prod-mfr" className="w-full">
                    <SelectValue placeholder="Select manufacturer…" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE_VALUE}>None</SelectItem>
                    {(manufacturersQuery.data ?? []).map((m) => (
                      <SelectItem key={m.id} value={String(m.id)}>
                        {m.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="prod-category">Category</Label>
                <Select
                  value={form.categoryId || NONE_VALUE}
                  onValueChange={(val) =>
                    setForm({ ...form, categoryId: val === NONE_VALUE ? "" : val })
                  }
                >
                  <SelectTrigger id="prod-category" className="w-full">
                    <SelectValue placeholder="Select category…" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE_VALUE}>None</SelectItem>
                    {(categoriesQuery.data ?? []).map((c) => (
                      <SelectItem key={c.id} value={String(c.id)}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="prod-type">Product Type</Label>
                <Select
                  value={form.typeId || NONE_VALUE}
                  onValueChange={(val) =>
                    setForm({ ...form, typeId: val === NONE_VALUE ? "" : val })
                  }
                >
                  <SelectTrigger id="prod-type" className="w-full">
                    <SelectValue placeholder="Select product type…" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE_VALUE}>None</SelectItem>
                    {(typesQuery.data ?? []).map((t) => (
                      <SelectItem key={t.id} value={String(t.id)}>
                        {t.name}
                        {t.brandName ? ` (${t.brandName})` : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="prod-uom">Primary Unit</Label>
                <Select
                  value={form.uomId || NONE_VALUE}
                  onValueChange={(val) =>
                    setForm({ ...form, uomId: val === NONE_VALUE ? "" : val })
                  }
                >
                  <SelectTrigger id="prod-uom" className="w-full">
                    <SelectValue placeholder="Select unit…" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE_VALUE}>None</SelectItem>
                    {(uomsQuery.data ?? []).map((u) => (
                      <SelectItem key={u.id} value={String(u.id)}>
                        {u.code}
                        {u.description ? ` — ${u.description}` : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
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
                <Label htmlFor="prod-remarks">Notes</Label>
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
                  ? "Saving…"
                  : editing
                    ? "Save Changes"
                    : "Add Product"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
