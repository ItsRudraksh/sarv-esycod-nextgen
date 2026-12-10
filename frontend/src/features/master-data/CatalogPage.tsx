import { useState, type FormEvent } from "react";
import { AlertCircle, Layers, Pencil, Plus, Scale, Tag } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import { ApiError } from "../../lib/api";
import type { Category, ProductType, Uom } from "../../lib/types";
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
import { Skeleton } from "../../components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "../../components/ui/tabs";
import { Textarea } from "../../components/ui/textarea";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "../../components/ui/tooltip";
import {
  useCategories,
  useProductTypes,
  useSaveCategory,
  useSaveProductType,
  useSaveUom,
  useUoms,
} from "./masterDataQueries";

type CatalogTab = "categories" | "product-types" | "uoms";

const categorySchema = z.object({
  name: z.string().trim().min(2, "Category name is required."),
  remarks: z.string().trim().optional(),
});

const productTypeSchema = z.object({
  name: z.string().trim().min(2, "Product type name is required."),
  brandName: z.string().trim().optional(),
  remarks: z.string().trim().optional(),
});

const uomSchema = z.object({
  code: z.string().trim().min(1, "Unit code is required.").max(16, "Unit code is too long."),
  description: z.string().trim().optional(),
  remarks: z.string().trim().optional(),
  isActive: z.boolean(),
});

function toNull(value: string): string | null {
  const t = value.trim();
  return t.length > 0 ? t : null;
}

export function CatalogPage() {
  const [activeTab, setActiveTab] = useState<CatalogTab>("categories");

  const categoriesQuery = useCategories();
  const productTypesQuery = useProductTypes();
  const uomsQuery = useUoms();

  const saveCategory = useSaveCategory();
  const saveProductType = useSaveProductType();
  const saveUom = useSaveUom();

  // Category modal state
  const [catOpen, setCatOpen] = useState(false);
  const [editingCat, setEditingCat] = useState<Category | null>(null);
  const [catForm, setCatForm] = useState({ name: "", remarks: "" });
  const [catError, setCatError] = useState<string | null>(null);

  // Product Type modal state
  const [typeOpen, setTypeOpen] = useState(false);
  const [editingType, setEditingType] = useState<ProductType | null>(null);
  const [typeForm, setTypeForm] = useState({ name: "", brandName: "", remarks: "" });
  const [typeError, setTypeError] = useState<string | null>(null);

  // UOM modal state
  const [uomOpen, setUomOpen] = useState(false);
  const [editingUom, setEditingUom] = useState<Uom | null>(null);
  const [uomForm, setUomForm] = useState({
    code: "",
    description: "",
    remarks: "",
    isActive: true,
  });
  const [uomError, setUomError] = useState<string | null>(null);

  function openCategoryDialog(item?: Category) {
    setEditingCat(item ?? null);
    setCatForm({ name: item?.name ?? "", remarks: item?.remarks ?? "" });
    setCatError(null);
    setCatOpen(true);
  }

  function openTypeDialog(item?: ProductType) {
    setEditingType(item ?? null);
    setTypeForm({
      name: item?.name ?? "",
      brandName: item?.brandName ?? "",
      remarks: item?.remarks ?? "",
    });
    setTypeError(null);
    setTypeOpen(true);
  }

  function openUomDialog(item?: Uom) {
    setEditingUom(item ?? null);
    setUomForm({
      code: item?.code ?? "",
      description: item?.description ?? "",
      remarks: item?.remarks ?? "",
      isActive: item?.isActive ?? true,
    });
    setUomError(null);
    setUomOpen(true);
  }

  async function handleSaveCategory(e: FormEvent) {
    e.preventDefault();
    setCatError(null);
    const parsed = categorySchema.safeParse(catForm);
    if (!parsed.success) {
      setCatError(parsed.error.issues[0]?.message ?? "Check required fields.");
      return;
    }
    try {
      await saveCategory.mutateAsync({
        id: editingCat?.id,
        payload: { name: catForm.name.trim(), remarks: toNull(catForm.remarks) },
      });
      toast.success(editingCat ? "Category updated" : "Category added");
      setCatOpen(false);
    } catch (err) {
      setCatError(err instanceof ApiError ? err.detail : "Could not save category.");
    }
  }

  async function handleSaveType(e: FormEvent) {
    e.preventDefault();
    setTypeError(null);
    const parsed = productTypeSchema.safeParse(typeForm);
    if (!parsed.success) {
      setTypeError(parsed.error.issues[0]?.message ?? "Check required fields.");
      return;
    }
    try {
      await saveProductType.mutateAsync({
        id: editingType?.id,
        payload: {
          name: typeForm.name.trim(),
          brandName: toNull(typeForm.brandName),
          remarks: toNull(typeForm.remarks),
        },
      });
      toast.success(editingType ? "Product type updated" : "Product type added");
      setTypeOpen(false);
    } catch (err) {
      setTypeError(err instanceof ApiError ? err.detail : "Could not save product type.");
    }
  }

  async function handleSaveUom(e: FormEvent) {
    e.preventDefault();
    setUomError(null);
    const parsed = uomSchema.safeParse(uomForm);
    if (!parsed.success) {
      setUomError(parsed.error.issues[0]?.message ?? "Check required fields.");
      return;
    }
    try {
      await saveUom.mutateAsync({
        id: editingUom?.id,
        payload: {
          code: uomForm.code.trim().toUpperCase(),
          description: toNull(uomForm.description),
          remarks: toNull(uomForm.remarks),
          isActive: uomForm.isActive,
        },
      });
      toast.success(editingUom ? "Unit updated" : "Unit added");
      setUomOpen(false);
    } catch (err) {
      setUomError(err instanceof ApiError ? err.detail : "Could not save unit.");
    }
  }

  const tabs: Array<{ id: CatalogTab; label: string; count: number; icon: typeof Layers }> = [
    {
      id: "categories",
      label: "Categories",
      count: categoriesQuery.data?.length ?? 0,
      icon: Layers,
    },
    {
      id: "product-types",
      label: "Product Types",
      count: productTypesQuery.data?.length ?? 0,
      icon: Tag,
    },
    {
      id: "uoms",
      label: "Units",
      count: uomsQuery.data?.length ?? 0,
      icon: Scale,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl font-extrabold tracking-tight text-foreground">
            Catalog &amp; Units
          </h1>
          <p className="text-sm text-muted-foreground">
            Manage product categories, product types, and measurement units.
          </p>
        </div>

        <Button
          onClick={() => {
            if (activeTab === "categories") openCategoryDialog();
            else if (activeTab === "product-types") openTypeDialog();
            else openUomDialog();
          }}
        >
          <Plus className="size-4" />
          {activeTab === "categories"
            ? "Add Category"
            : activeTab === "product-types"
              ? "Add Product Type"
              : "Add Unit"}
        </Button>
      </div>

      {/* Official shadcn Tabs */}
      <Tabs
        value={activeTab}
        onValueChange={(value) => setActiveTab(value as CatalogTab)}
      >
        <TabsList className="h-auto flex-wrap gap-1 p-1">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            return (
              <TabsTrigger key={tab.id} value={tab.id} className="gap-2 px-3 py-1.5">
                <Icon className="size-4" aria-hidden="true" />
                <span>{tab.label}</span>
                <Badge variant="secondary" className="px-1.5 py-0 font-mono-tabular text-[11px]">
                  {tab.count}
                </Badge>
              </TabsTrigger>
            );
          })}
        </TabsList>
      </Tabs>

      {/* Categories Tab */}
      {activeTab === "categories" && (
        <section aria-label="Categories">
          {categoriesQuery.isLoading ? (
            <div className="space-y-2.5">
              {[1, 2, 3].map((n) => (
                <Skeleton key={n} className="h-14 w-full rounded-xl" />
              ))}
            </div>
          ) : (categoriesQuery.data?.length ?? 0) === 0 ? (
            <Empty className="border bg-card">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <Layers className="size-5" />
                </EmptyMedia>
                <EmptyTitle>No categories yet</EmptyTitle>
                <EmptyDescription>
                  Create your first product category to organize APIs and intermediates.
                </EmptyDescription>
              </EmptyHeader>
              <EmptyContent>
                <Button onClick={() => openCategoryDialog()}>
                  <Plus className="size-4" />
                  Add Category
                </Button>
              </EmptyContent>
            </Empty>
          ) : (
            <>
              <div className="hidden overflow-hidden rounded-xl border border-border bg-card sm:block">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-border bg-surface text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      <th className="px-4 py-3">Category Name</th>
                      <th className="px-4 py-3">Notes</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {(categoriesQuery.data ?? []).map((item) => (
                      <tr key={item.id} className="hover:bg-surface/60">
                        <td className="px-4 py-3 font-semibold text-foreground">{item.name}</td>
                        <td className="px-4 py-3 text-muted-foreground">{item.remarks || "—"}</td>
                        <td className="px-4 py-3 text-right">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => openCategoryDialog(item)}
                          >
                            <Pencil className="size-3.5" />
                            Edit
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="space-y-3 sm:hidden">
                {(categoriesQuery.data ?? []).map((item) => (
                  <Card key={item.id}>
                    <CardContent className="flex items-start justify-between gap-3 pt-4">
                      <div className="min-w-0 space-y-1">
                        <p className="text-sm font-bold text-foreground">{item.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {item.remarks || "No notes"}
                        </p>
                      </div>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button
                            variant="outline"
                            size="icon-sm"
                            onClick={() => openCategoryDialog(item)}
                            aria-label={`Edit ${item.name}`}
                          >
                            <Pencil className="size-4" />
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent>Edit category</TooltipContent>
                      </Tooltip>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </>
          )}
        </section>
      )}

      {/* Product Types Tab */}
      {activeTab === "product-types" && (
        <section aria-label="Product Types">
          {productTypesQuery.isLoading ? (
            <div className="space-y-2.5">
              {[1, 2, 3].map((n) => (
                <Skeleton key={n} className="h-14 w-full rounded-xl" />
              ))}
            </div>
          ) : (productTypesQuery.data?.length ?? 0) === 0 ? (
            <Empty className="border bg-card">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <Tag className="size-5" />
                </EmptyMedia>
                <EmptyTitle>No product types yet</EmptyTitle>
                <EmptyDescription>
                  Add product types to group products by formulation or brand.
                </EmptyDescription>
              </EmptyHeader>
              <EmptyContent>
                <Button onClick={() => openTypeDialog()}>
                  <Plus className="size-4" />
                  Add Product Type
                </Button>
              </EmptyContent>
            </Empty>
          ) : (
            <>
              <div className="hidden overflow-hidden rounded-xl border border-border bg-card sm:block">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-border bg-surface text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      <th className="px-4 py-3">Type Name</th>
                      <th className="px-4 py-3">Brand Name</th>
                      <th className="px-4 py-3">Notes</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {(productTypesQuery.data ?? []).map((item) => (
                      <tr key={item.id} className="hover:bg-surface/60">
                        <td className="px-4 py-3 font-semibold text-foreground">{item.name}</td>
                        <td className="px-4 py-3 text-foreground">{item.brandName || "—"}</td>
                        <td className="px-4 py-3 text-muted-foreground">{item.remarks || "—"}</td>
                        <td className="px-4 py-3 text-right">
                          <Button variant="outline" size="sm" onClick={() => openTypeDialog(item)}>
                            <Pencil className="size-3.5" />
                            Edit
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="space-y-3 sm:hidden">
                {(productTypesQuery.data ?? []).map((item) => (
                  <Card key={item.id}>
                    <CardContent className="flex items-start justify-between gap-3 pt-4">
                      <div className="min-w-0 space-y-1">
                        <p className="text-sm font-bold text-foreground">{item.name}</p>
                        {item.brandName && (
                          <Badge variant="cyan" className="text-[11px]">
                            {item.brandName}
                          </Badge>
                        )}
                        <p className="text-xs text-muted-foreground">
                          {item.remarks || "No notes"}
                        </p>
                      </div>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button
                            variant="outline"
                            size="icon-sm"
                            onClick={() => openTypeDialog(item)}
                            aria-label={`Edit ${item.name}`}
                          >
                            <Pencil className="size-4" />
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent>Edit product type</TooltipContent>
                      </Tooltip>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </>
          )}
        </section>
      )}

      {/* Units Tab */}
      {activeTab === "uoms" && (
        <section aria-label="Units of Measure">
          {uomsQuery.isLoading ? (
            <div className="space-y-2.5">
              {[1, 2, 3, 4].map((n) => (
                <Skeleton key={n} className="h-14 w-full rounded-xl" />
              ))}
            </div>
          ) : (uomsQuery.data?.length ?? 0) === 0 ? (
            <Empty className="border bg-card">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <Scale className="size-5" />
                </EmptyMedia>
                <EmptyTitle>No measurement units yet</EmptyTitle>
                <EmptyDescription>
                  Add units such as KG, G, or L for batch and container weights.
                </EmptyDescription>
              </EmptyHeader>
              <EmptyContent>
                <Button onClick={() => openUomDialog()}>
                  <Plus className="size-4" />
                  Add Unit
                </Button>
              </EmptyContent>
            </Empty>
          ) : (
            <>
              <div className="hidden overflow-hidden rounded-xl border border-border bg-card sm:block">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-border bg-surface text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      <th className="px-4 py-3">Code</th>
                      <th className="px-4 py-3">Description</th>
                      <th className="px-4 py-3">Notes</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {(uomsQuery.data ?? []).map((item) => (
                      <tr key={item.id} className="hover:bg-surface/60">
                        <td className="px-4 py-3 font-mono-tabular font-semibold text-foreground">
                          {item.code}
                        </td>
                        <td className="px-4 py-3 text-foreground">{item.description || "—"}</td>
                        <td className="px-4 py-3 text-muted-foreground">{item.remarks || "—"}</td>
                        <td className="px-4 py-3">
                          <Badge variant={item.isActive ? "success" : "secondary"}>
                            {item.isActive ? "Active" : "Inactive"}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <Button variant="outline" size="sm" onClick={() => openUomDialog(item)}>
                            <Pencil className="size-3.5" />
                            Edit
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="space-y-3 sm:hidden">
                {(uomsQuery.data ?? []).map((item) => (
                  <Card key={item.id}>
                    <CardContent className="flex items-start justify-between gap-3 pt-4">
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-mono-tabular text-sm font-bold text-foreground">
                            {item.code}
                          </span>
                          <Badge variant={item.isActive ? "success" : "secondary"}>
                            {item.isActive ? "Active" : "Inactive"}
                          </Badge>
                        </div>
                        <p className="text-xs font-medium text-foreground">
                          {item.description || "—"}
                        </p>
                        {item.remarks && (
                          <p className="text-xs text-muted-foreground">{item.remarks}</p>
                        )}
                      </div>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button
                            variant="outline"
                            size="icon-sm"
                            onClick={() => openUomDialog(item)}
                            aria-label={`Edit ${item.code}`}
                          >
                            <Pencil className="size-4" />
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent>Edit unit</TooltipContent>
                      </Tooltip>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </>
          )}
        </section>
      )}

      {/* Category Dialog */}
      <Dialog open={catOpen} onOpenChange={setCatOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingCat ? "Edit Category" : "Add Category"}</DialogTitle>
            <DialogDescription>
              Group products into categories such as APIs, Phytochemicals, or Intermediates.
            </DialogDescription>
          </DialogHeader>
          {catError && (
            <Alert variant="destructive">
              <AlertCircle className="size-4" aria-hidden="true" />
              <AlertDescription>{catError}</AlertDescription>
            </Alert>
          )}
          <form onSubmit={handleSaveCategory} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="cat-name">Category Name *</Label>
              <Input
                id="cat-name"
                value={catForm.name}
                onChange={(e) => setCatForm({ ...catForm, name: e.target.value })}
                placeholder="Oncology Intermediates"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cat-remarks">Notes</Label>
              <Textarea
                id="cat-remarks"
                value={catForm.remarks}
                onChange={(e) => setCatForm({ ...catForm, remarks: e.target.value })}
                rows={2}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCatOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saveCategory.isPending}>
                {saveCategory.isPending ? "Saving…" : "Save Category"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Product Type Dialog */}
      <Dialog open={typeOpen} onOpenChange={setTypeOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingType ? "Edit Product Type" : "Add Product Type"}</DialogTitle>
            <DialogDescription>
              Define a product type and optional brand name.
            </DialogDescription>
          </DialogHeader>
          {typeError && (
            <Alert variant="destructive">
              <AlertCircle className="size-4" aria-hidden="true" />
              <AlertDescription>{typeError}</AlertDescription>
            </Alert>
          )}
          <form onSubmit={handleSaveType} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="type-name">Type Name *</Label>
              <Input
                id="type-name"
                value={typeForm.name}
                onChange={(e) => setTypeForm({ ...typeForm, name: e.target.value })}
                placeholder="Bulk API"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="type-brand">Brand Name</Label>
              <Input
                id="type-brand"
                value={typeForm.brandName}
                onChange={(e) => setTypeForm({ ...typeForm, brandName: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="type-remarks">Notes</Label>
              <Textarea
                id="type-remarks"
                value={typeForm.remarks}
                onChange={(e) => setTypeForm({ ...typeForm, remarks: e.target.value })}
                rows={2}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setTypeOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saveProductType.isPending}>
                {saveProductType.isPending ? "Saving…" : "Save Type"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* UOM Dialog */}
      <Dialog open={uomOpen} onOpenChange={setUomOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingUom ? "Edit Unit" : "Add Unit"}</DialogTitle>
            <DialogDescription>
              Standard measurement units used across batches and containers.
            </DialogDescription>
          </DialogHeader>
          {uomError && (
            <Alert variant="destructive">
              <AlertCircle className="size-4" aria-hidden="true" />
              <AlertDescription>{uomError}</AlertDescription>
            </Alert>
          )}
          <form onSubmit={handleSaveUom} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="uom-code">Code *</Label>
              <Input
                id="uom-code"
                className="font-mono-tabular uppercase"
                value={uomForm.code}
                onChange={(e) => setUomForm({ ...uomForm, code: e.target.value })}
                placeholder="KGS"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="uom-desc">Description</Label>
              <Input
                id="uom-desc"
                value={uomForm.description}
                onChange={(e) => setUomForm({ ...uomForm, description: e.target.value })}
                placeholder="Kilograms"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="uom-remarks">Notes</Label>
              <Textarea
                id="uom-remarks"
                value={uomForm.remarks}
                onChange={(e) => setUomForm({ ...uomForm, remarks: e.target.value })}
                rows={2}
              />
            </div>
            <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border border-border bg-surface px-3.5 py-2">
              <Checkbox
                checked={uomForm.isActive}
                onCheckedChange={(checked) =>
                  setUomForm({ ...uomForm, isActive: checked === true })
                }
              />
              <span className="text-sm font-medium text-foreground">Active unit</span>
            </label>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setUomOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saveUom.isPending}>
                {saveUom.isPending ? "Saving…" : "Save Unit"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
