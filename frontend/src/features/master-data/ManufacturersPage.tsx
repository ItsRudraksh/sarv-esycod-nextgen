import { useState } from "react";
import { useForm } from "@tanstack/react-form";
import { AlertCircle, Building2, Globe, Mail, MapPin, Pencil, Phone, Plus } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import { ApiError } from "../../lib/api";
import type { Manufacturer, ManufacturerPayload } from "../../lib/types";
import { useSaveShortcut } from "../../hooks/useSaveShortcut";
import { Alert, AlertDescription } from "../../components/ui/alert";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "../../components/ui/card";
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
import { Textarea } from "../../components/ui/textarea";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "../../components/ui/tooltip";
import { useManufacturers, useSaveManufacturer } from "./masterDataQueries";

const manufacturerSchema = z.object({
  name: z.string().trim().min(2, "Manufacturer name is required."),
  drugLicenseNo: z.string().trim().optional(),
  gstNo: z.string().trim().optional(),
  gs1CompanyPrefix: z.string().trim().optional(),
  labelFormatNo: z.string().trim().optional(),
  packingFormatNo: z.string().trim().optional(),
  checklistFormatNo: z.string().trim().optional(),
  address: z.string().trim().optional(),
  contactNo: z.string().trim().optional(),
  email: z
    .string()
    .trim()
    .refine(
      (v) => v === "" || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v),
      "Enter a valid email address.",
    ),
  website: z.string().trim().optional(),
  remarks: z.string().trim().optional(),
  isActive: z.boolean(),
});

interface FormState {
  name: string;
  drugLicenseNo: string;
  gstNo: string;
  gs1CompanyPrefix: string;
  labelFormatNo: string;
  packingFormatNo: string;
  checklistFormatNo: string;
  address: string;
  contactNo: string;
  email: string;
  website: string;
  remarks: string;
  isActive: boolean;
}

const EMPTY_FORM: FormState = {
  name: "",
  drugLicenseNo: "",
  gstNo: "",
  gs1CompanyPrefix: "",
  labelFormatNo: "",
  packingFormatNo: "",
  checklistFormatNo: "",
  address: "",
  contactNo: "",
  email: "",
  website: "",
  remarks: "",
  isActive: true,
};

function toNull(value: string): string | null {
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function ManufacturersPage() {
  const { data: manufacturers = [], isLoading, isError } = useManufacturers();
  const saveMutation = useSaveManufacturer();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Manufacturer | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const form = useForm({
    defaultValues: EMPTY_FORM,
    onSubmit: async ({ value }) => {
      setFormError(null);

      const parsed = manufacturerSchema.safeParse(value);
      if (!parsed.success) {
        setFormError(parsed.error.issues[0]?.message ?? "Please check required fields.");
        return;
      }

      const payload: ManufacturerPayload = {
        name: value.name.trim(),
        drugLicenseNo: toNull(value.drugLicenseNo),
        gstNo: toNull(value.gstNo),
        gs1CompanyPrefix: toNull(value.gs1CompanyPrefix),
        labelFormatNo: toNull(value.labelFormatNo),
        packingFormatNo: toNull(value.packingFormatNo),
        checklistFormatNo: toNull(value.checklistFormatNo),
        address: toNull(value.address),
        contactNo: toNull(value.contactNo),
        email: toNull(value.email),
        website: toNull(value.website),
        remarks: toNull(value.remarks),
        isActive: value.isActive,
      };

      try {
        await saveMutation.mutateAsync({ id: editing?.id, payload });
        toast.success(editing ? "Manufacturer updated" : "Manufacturer added");
        setDialogOpen(false);
      } catch (err) {
        setFormError(err instanceof ApiError ? err.detail : "Could not save manufacturer.");
      }
    },
  });

  useSaveShortcut(() => {
    void form.handleSubmit();
  }, dialogOpen && !saveMutation.isPending);

  function openCreate() {
    setEditing(null);
    form.reset(EMPTY_FORM);
    setFormError(null);
    setDialogOpen(true);
  }

  function openEdit(item: Manufacturer) {
    setEditing(item);
    form.reset({
      name: item.name,
      drugLicenseNo: item.drugLicenseNo ?? "",
      gstNo: item.gstNo ?? "",
      gs1CompanyPrefix: item.gs1CompanyPrefix ?? "",
      labelFormatNo: item.labelFormatNo ?? "",
      packingFormatNo: item.packingFormatNo ?? "",
      checklistFormatNo: item.checklistFormatNo ?? "",
      address: item.address ?? "",
      contactNo: item.contactNo ?? "",
      email: item.email ?? "",
      website: item.website ?? "",
      remarks: item.remarks ?? "",
      isActive: item.isActive,
    });
    setFormError(null);
    setDialogOpen(true);
  }

  return (
    <div className="@container space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl font-extrabold tracking-tight text-foreground">
            Manufacturers
          </h1>
          <p className="text-sm text-muted-foreground">
            Manufacturing sites, drug licences, GST details, and label format numbers.
          </p>
        </div>
        <Button onClick={openCreate}>
          <Plus className="size-4" />
          Add Manufacturer
        </Button>
      </div>

      {isError && (
        <Alert variant="destructive">
          <AlertCircle className="size-4" aria-hidden="true" />
          <AlertDescription>
            Could not load manufacturers. Refresh the page and try again.
          </AlertDescription>
        </Alert>
      )}

      {isLoading ? (
        <div className="grid grid-cols-1 gap-4 @2xl:grid-cols-2">
          {[1, 2].map((n) => (
            <Skeleton key={n} className="h-56 w-full rounded-xl" />
          ))}
        </div>
      ) : manufacturers.length === 0 ? (
        <Empty className="border bg-card">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Building2 className="size-5" />
            </EmptyMedia>
            <EmptyTitle>No manufacturers added</EmptyTitle>
            <EmptyDescription>
              Add M/s Sarv Biolabs or another manufacturing site to get started.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button onClick={openCreate}>
              <Plus className="size-4" />
              Add Manufacturer
            </Button>
          </EmptyContent>
        </Empty>
      ) : (
        <div className="grid grid-cols-1 gap-4 @2xl:grid-cols-2">
          {manufacturers.map((site) => (
            <Card key={site.id} className="flex flex-col justify-between">
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <CardTitle className="truncate">{site.name}</CardTitle>
                      <Badge variant={site.isActive ? "success" : "secondary"}>
                        {site.isActive ? "Active" : "Inactive"}
                      </Badge>
                    </div>
                    {site.address && (
                      <CardDescription className="flex items-start gap-1.5 text-xs">
                        <MapPin className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
                        <span>{site.address}</span>
                      </CardDescription>
                    )}
                  </div>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        variant="outline"
                        size="icon-sm"
                        onClick={() => openEdit(site)}
                        aria-label={`Edit ${site.name}`}
                      >
                        <Pencil className="size-4" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>Edit site details</TooltipContent>
                  </Tooltip>
                </div>
              </CardHeader>

              <CardContent className="space-y-4">
                <dl className="grid grid-cols-1 gap-2.5 rounded-xl border border-border bg-surface p-3.5 text-xs sm:grid-cols-2">
                  <div>
                    <dt className="text-muted-foreground">Drug Licence No.</dt>
                    <dd className="mt-0.5 font-mono-tabular font-semibold text-foreground">
                      {site.drugLicenseNo || "—"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">GSTIN</dt>
                    <dd className="mt-0.5 font-mono-tabular font-semibold text-foreground">
                      {site.gstNo || "—"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">GS1 Company Prefix</dt>
                    <dd className="mt-0.5 font-mono-tabular font-semibold text-foreground">
                      {site.gs1CompanyPrefix || "—"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Label Format No.</dt>
                    <dd className="mt-0.5 font-mono-tabular font-semibold text-foreground">
                      {site.labelFormatNo || "—"}
                    </dd>
                  </div>
                  {(site.packingFormatNo || site.checklistFormatNo) && (
                    <>
                      <div>
                        <dt className="text-muted-foreground">Packing Format No.</dt>
                        <dd className="mt-0.5 font-mono-tabular font-semibold text-foreground">
                          {site.packingFormatNo || "—"}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">Checklist Format No.</dt>
                        <dd className="mt-0.5 font-mono-tabular font-semibold text-foreground">
                          {site.checklistFormatNo || "—"}
                        </dd>
                      </div>
                    </>
                  )}
                </dl>

                <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
                  {site.contactNo && (
                    <span className="inline-flex items-center gap-1.5 font-mono-tabular">
                      <Phone className="size-3.5" />
                      {site.contactNo}
                    </span>
                  )}
                  {site.email && (
                    <span className="inline-flex items-center gap-1.5">
                      <Mail className="size-3.5" />
                      {site.email}
                    </span>
                  )}
                  {site.website && (
                    <span className="inline-flex items-center gap-1.5">
                      <Globe className="size-3.5" />
                      {site.website}
                    </span>
                  )}
                </div>

                {site.remarks && (
                  <p className="border-t border-border pt-2.5 text-xs text-muted-foreground">
                    {site.remarks}
                  </p>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Create / Edit Manufacturer Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-h-[90dvh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit Manufacturer" : "Add Manufacturer"}</DialogTitle>
            <DialogDescription>
              Update site licences, GS1 prefix, and label format numbers. Press Ctrl+S to save.
            </DialogDescription>
          </DialogHeader>

          {formError && (
            <Alert variant="destructive">
              <AlertCircle className="size-4" aria-hidden="true" />
              <AlertDescription>{formError}</AlertDescription>
            </Alert>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              e.stopPropagation();
              void form.handleSubmit();
            }}
            className="space-y-4"
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <form.Field name="name">
                {(field) => (
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="mfr-name">Manufacturer Name *</Label>
                    <Input
                      id="mfr-name"
                      value={field.state.value}
                      onChange={(e) => field.handleChange(e.target.value)}
                      placeholder="M/s Sarv Biolabs Private Limited"
                      required
                    />
                  </div>
                )}
              </form.Field>

              <form.Field name="drugLicenseNo">
                {(field) => (
                  <div className="space-y-1.5">
                    <Label htmlFor="mfr-lic">Drug Licence No.</Label>
                    <Input
                      id="mfr-lic"
                      className="font-mono-tabular"
                      value={field.state.value}
                      onChange={(e) => field.handleChange(e.target.value)}
                      placeholder="S-MNB/08/07"
                    />
                  </div>
                )}
              </form.Field>

              <form.Field name="gstNo">
                {(field) => (
                  <div className="space-y-1.5">
                    <Label htmlFor="mfr-gst">GSTIN</Label>
                    <Input
                      id="mfr-gst"
                      className="font-mono-tabular"
                      value={field.state.value}
                      onChange={(e) => field.handleChange(e.target.value)}
                      placeholder="02AAICS6960Q1ZQ"
                    />
                  </div>
                )}
              </form.Field>

              <form.Field name="gs1CompanyPrefix">
                {(field) => (
                  <div className="space-y-1.5">
                    <Label htmlFor="mfr-gs1">GS1 Company Prefix</Label>
                    <Input
                      id="mfr-gs1"
                      className="font-mono-tabular"
                      value={field.state.value}
                      onChange={(e) => field.handleChange(e.target.value)}
                      placeholder="AAICS6960Q"
                    />
                  </div>
                )}
              </form.Field>

              <form.Field name="labelFormatNo">
                {(field) => (
                  <div className="space-y-1.5">
                    <Label htmlFor="mfr-label-fmt">Label Format No.</Label>
                    <Input
                      id="mfr-label-fmt"
                      className="font-mono-tabular"
                      value={field.state.value}
                      onChange={(e) => field.handleChange(e.target.value)}
                      placeholder="Format No: F/QA/058/02-02"
                    />
                  </div>
                )}
              </form.Field>

              <form.Field name="packingFormatNo">
                {(field) => (
                  <div className="space-y-1.5">
                    <Label htmlFor="mfr-packing-fmt">Packing Format No.</Label>
                    <Input
                      id="mfr-packing-fmt"
                      className="font-mono-tabular"
                      value={field.state.value}
                      onChange={(e) => field.handleChange(e.target.value)}
                    />
                  </div>
                )}
              </form.Field>

              <form.Field name="checklistFormatNo">
                {(field) => (
                  <div className="space-y-1.5">
                    <Label htmlFor="mfr-check-fmt">Checklist Format No.</Label>
                    <Input
                      id="mfr-check-fmt"
                      className="font-mono-tabular"
                      value={field.state.value}
                      onChange={(e) => field.handleChange(e.target.value)}
                    />
                  </div>
                )}
              </form.Field>

              <form.Field name="contactNo">
                {(field) => (
                  <div className="space-y-1.5">
                    <Label htmlFor="mfr-contact">Contact No.</Label>
                    <Input
                      id="mfr-contact"
                      className="font-mono-tabular"
                      value={field.state.value}
                      onChange={(e) => field.handleChange(e.target.value)}
                    />
                  </div>
                )}
              </form.Field>

              <form.Field name="email">
                {(field) => (
                  <div className="space-y-1.5">
                    <Label htmlFor="mfr-email">Email</Label>
                    <Input
                      id="mfr-email"
                      type="email"
                      value={field.state.value}
                      onChange={(e) => field.handleChange(e.target.value)}
                      placeholder="qa@sarvbiolabs.com"
                    />
                  </div>
                )}
              </form.Field>

              <form.Field name="website">
                {(field) => (
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="mfr-website">Website</Label>
                    <Input
                      id="mfr-website"
                      value={field.state.value}
                      onChange={(e) => field.handleChange(e.target.value)}
                      placeholder="https://sarvbiolabs.com"
                    />
                  </div>
                )}
              </form.Field>

              <form.Field name="address">
                {(field) => (
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="mfr-address">Site Address</Label>
                    <Textarea
                      id="mfr-address"
                      value={field.state.value}
                      onChange={(e) => field.handleChange(e.target.value)}
                      rows={2}
                    />
                  </div>
                )}
              </form.Field>

              <form.Field name="remarks">
                {(field) => (
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="mfr-remarks">Notes</Label>
                    <Textarea
                      id="mfr-remarks"
                      value={field.state.value}
                      onChange={(e) => field.handleChange(e.target.value)}
                      rows={2}
                    />
                  </div>
                )}
              </form.Field>

              <form.Field name="isActive">
                {(field) => (
                  <div className="sm:col-span-2">
                    <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border border-border bg-surface px-3.5 py-2">
                      <Checkbox
                        checked={field.state.value}
                        onCheckedChange={(checked) => field.handleChange(checked === true)}
                      />
                      <span className="text-sm font-medium text-foreground">
                        Active manufacturing site
                      </span>
                    </label>
                  </div>
                )}
              </form.Field>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saveMutation.isPending}>
                {saveMutation.isPending ? "Saving…" : editing ? "Save Changes" : "Add Site"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
