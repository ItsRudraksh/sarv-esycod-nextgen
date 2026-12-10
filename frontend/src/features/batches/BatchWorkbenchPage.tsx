import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from '@tanstack/react-router';
import { useVirtualizer } from '@tanstack/react-virtual';
import {
  AlertCircle,
  ArrowLeft,
  Layers,
  Lock,
  Plus,
  Save,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { z } from 'zod';
import { ApiError } from '../../lib/api';
import {
  BATCH_STATUS_META,
  CONTAINER_TYPE_LABELS,
  type ContainerTypeCode,
  type CreateUpdateBatchPayload,
} from '../../lib/types';
import { cn } from '../../lib/utils';
import { useProducts, useUoms } from '../master-data/masterDataQueries';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { useBatchDetail, useSaveBatch } from './batchQueries';

interface ContainerRowDraft {
  uid: string;
  id?: number;
  containerNo: string;
  containerType: ContainerTypeCode;
  uomId: string;
  containerSize: string;
  containerArNo: string;
  sealNo: string;
  tareWeight: string;
  grossWeight: string;
  innerBag: string;
  middleBag: string;
  outerBag: string;
}

interface BatchFormState {
  productId: string;
  batchNo: string;
  isLot: boolean;
  mfgDate: string;
  expiryDate: string;
  retestDate: string;
  batchSize: string;
  balanceNo: string;
  leastCount: string;
  uomPrecision: number;
  controlledRoom: boolean;
  storageCondition: string;
  saleorderNo: string;
  customerName: string;
  totalDispatchQty: string;
  specimenCopy: boolean;
  labelCopy: string;
  outerLabel: boolean;
  remarks: string;
}

const NONE_VALUE = '__none__';

const batchHeaderSchema = z.object({
  productId: z.string().min(1, 'Select an approved product.'),
  batchNo: z.string().trim().min(2, 'Batch / Lot number is required.').max(100),
  mfgDate: z.string().min(1, 'Manufacturing date is required.'),
  batchSize: z
    .string()
    .refine((v) => Number.isFinite(Number(v)) && Number(v) > 0, 'Batch size must be greater than 0.'),
  labelCopy: z
    .string()
    .refine(
      (v) => Number.isInteger(Number(v)) && Number(v) >= 1,
      'Label copy count must be an integer >= 1.',
    ),
});

let uidCounter = 1;
function nextUid(): string {
  uidCounter += 1;
  return `cnt-${Date.now()}-${uidCounter}`;
}

function makeDefaultContainer(index: number, defaultUomId: string): ContainerRowDraft {
  return {
    uid: nextUid(),
    containerNo: String(index + 1).padStart(3, '0'),
    containerType: 2,
    uomId: defaultUomId,
    containerSize: '',
    containerArNo: '',
    sealNo: '',
    tareWeight: '0',
    grossWeight: '',
    innerBag: '',
    middleBag: '',
    outerBag: '',
  };
}

function todayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseOptionalNumber(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : null;
}

function toNull(raw: string): string | null {
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function BatchWorkbenchPage() {
  const navigate = useNavigate();
  const params = useParams({ strict: false }) as { batchId?: string };
  const numericBatchId = params.batchId ? Number(params.batchId) : undefined;
  const isEditMode = typeof numericBatchId === 'number' && Number.isFinite(numericBatchId);

  const detailQuery = useBatchDetail(isEditMode ? numericBatchId : null);
  const productsQuery = useProducts('');
  const uomsQuery = useUoms();
  const saveBatch = useSaveBatch();

  const defaultUomId = useMemo(() => {
    const first = uomsQuery.data?.[0];
    return first ? String(first.id) : '';
  }, [uomsQuery.data]);

  const approvedProducts = useMemo(
    () => (productsQuery.data ?? []).filter((p) => Boolean(p.approvedOn)),
    [productsQuery.data],
  );
  const unapprovedProducts = useMemo(
    () => (productsQuery.data ?? []).filter((p) => !p.approvedOn),
    [productsQuery.data],
  );

  const [form, setForm] = useState<BatchFormState>({
    productId: '',
    batchNo: '',
    isLot: false,
    mfgDate: todayIsoDate(),
    expiryDate: '',
    retestDate: '',
    batchSize: '',
    balanceNo: '',
    leastCount: '0.001',
    uomPrecision: 3,
    controlledRoom: false,
    storageCondition: '',
    saleorderNo: '',
    customerName: '',
    totalDispatchQty: '',
    specimenCopy: false,
    labelCopy: '1',
    outerLabel: false,
    remarks: '',
  });

  const [containers, setContainers] = useState<ContainerRowDraft[]>(() => [
    makeDefaultContainer(0, ''),
  ]);
  const [hydratedId, setHydratedId] = useState<number | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (isEditMode || !defaultUomId) return;
    setContainers((prev) =>
      prev.map((row) => (row.uomId ? row : { ...row, uomId: defaultUomId })),
    );
  }, [defaultUomId, isEditMode]);

  useEffect(() => {
    const detail = detailQuery.data;
    if (!isEditMode || !detail || hydratedId === detail.id) return;

    setForm({
      productId: String(detail.productId),
      batchNo: detail.batchNo,
      isLot: detail.isLot,
      mfgDate: detail.mfgDate ?? todayIsoDate(),
      expiryDate: detail.expiryDate ?? '',
      retestDate: detail.retestDate ?? '',
      batchSize: String(detail.batchSize),
      balanceNo: detail.balanceNo ?? '',
      leastCount:
        detail.leastCount !== null && detail.leastCount !== undefined
          ? String(detail.leastCount)
          : '',
      uomPrecision: detail.uomPrecision ?? 3,
      controlledRoom: detail.controlledRoom,
      storageCondition: detail.storageCondition ?? '',
      saleorderNo: detail.saleorderNo ?? '',
      customerName: detail.customerName ?? '',
      totalDispatchQty:
        detail.totalDispatchQty !== null && detail.totalDispatchQty !== undefined
          ? String(detail.totalDispatchQty)
          : '',
      specimenCopy: detail.specimenCopy,
      labelCopy: String(detail.labelCopy ?? 1),
      outerLabel: detail.outerLabel,
      remarks: detail.remarks ?? '',
    });

    setContainers(
      detail.containers.length > 0
        ? detail.containers.map((c) => ({
            uid: nextUid(),
            id: c.id,
            containerNo: c.containerNo,
            containerType: c.containerType,
            uomId: String(c.uomId),
            containerSize: c.containerSize ?? '',
            containerArNo: c.containerArNo ?? '',
            sealNo: c.sealNo ?? '',
            tareWeight: String(c.tareWeight),
            grossWeight: String(c.grossWeight),
            innerBag: c.innerBag ?? '',
            middleBag: c.middleBag ?? '',
            outerBag: c.outerBag ?? '',
          }))
        : [makeDefaultContainer(0, defaultUomId)],
    );

    setHydratedId(detail.id);
  }, [detailQuery.data, isEditMode, hydratedId, defaultUomId]);

  const isLocked = Boolean(isEditMode && detailQuery.data && detailQuery.data.status >= 3);
  const precision = Math.min(4, Math.max(1, form.uomPrecision));

  const scrollParentRef = useRef<HTMLDivElement | null>(null);
  const rowVirtualizer = useVirtualizer({
    count: containers.length,
    getScrollElement: () => scrollParentRef.current,
    estimateSize: () => 176,
    overscan: 6,
  });

  function updateContainer(uid: string, patch: Partial<ContainerRowDraft>) {
    setContainers((prev) =>
      prev.map((row) => (row.uid === uid ? { ...row, ...patch } : row)),
    );
  }

  function addContainers(count: number) {
    setContainers((prev) => {
      const startIndex = prev.length;
      const added: ContainerRowDraft[] = [];
      for (let i = 0; i < count; i += 1) {
        added.push(makeDefaultContainer(startIndex + i, defaultUomId));
      }
      return [...prev, ...added];
    });
  }

  function removeContainer(uid: string) {
    setContainers((prev) => {
      if (prev.length <= 1) return prev;
      return prev.filter((row) => row.uid !== uid);
    });
  }

  const totalNetWeight = useMemo(() => {
    return containers.reduce((sum, row) => {
      const tare = Number(row.tareWeight);
      const gross = Number(row.grossWeight);
      if (!Number.isFinite(tare) || !Number.isFinite(gross) || gross < tare) return sum;
      return sum + (gross - tare);
    }, 0);
  }, [containers]);

  function handleProductChange(productId: string) {
    const selected = (productsQuery.data ?? []).find((p) => String(p.id) === productId);
    setForm((prev) => ({
      ...prev,
      productId,
      storageCondition: prev.storageCondition || selected?.storage || '',
    }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isLocked) return;
    setFormError(null);

    const parsed = batchHeaderSchema.safeParse(form);
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'Please review required batch fields.');
      return;
    }

    if (containers.length === 0) {
      setFormError('At least one container row is required.');
      return;
    }

    const mappedContainers: CreateUpdateBatchPayload['containers'] = [];
    const seenNos = new Set<string>();

    for (let i = 0; i < containers.length; i += 1) {
      const row = containers[i];
      const cNo = row.containerNo.trim();
      if (!cNo) {
        setFormError(`Container row #${i + 1} requires a Container No.`);
        return;
      }
      if (seenNos.has(cNo)) {
        setFormError(`Duplicate Container No. "${cNo}" found at row #${i + 1}.`);
        return;
      }
      seenNos.add(cNo);

      const uomIdNum = Number(row.uomId);
      if (!Number.isFinite(uomIdNum) || uomIdNum <= 0) {
        setFormError(`Container "${cNo}" requires a Unit of Measure.`);
        return;
      }

      const tare = Number(row.tareWeight);
      const gross = Number(row.grossWeight);
      if (!Number.isFinite(tare) || tare < 0) {
        setFormError(`Container "${cNo}" must have a valid Tare Weight (>= 0).`);
        return;
      }
      if (!Number.isFinite(gross) || gross < tare) {
        setFormError(`Container "${cNo}" Gross Weight must be greater than or equal to Tare Weight.`);
        return;
      }

      mappedContainers.push({
        id: row.id,
        containerNo: cNo,
        containerType: row.containerType,
        uomId: uomIdNum,
        containerSize: toNull(row.containerSize),
        containerArNo: toNull(row.containerArNo),
        sealNo: toNull(row.sealNo),
        tareWeight: Number(tare.toFixed(precision)),
        grossWeight: Number(gross.toFixed(precision)),
        innerBag: toNull(row.innerBag),
        middleBag: toNull(row.middleBag),
        outerBag: toNull(row.outerBag),
      });
    }

    const payload: CreateUpdateBatchPayload = {
      productId: Number(form.productId),
      batchNo: form.batchNo.trim(),
      isLot: form.isLot,
      mfgDate: form.mfgDate,
      expiryDate: toNull(form.expiryDate),
      retestDate: toNull(form.retestDate),
      batchSize: Number(Number(form.batchSize).toFixed(precision)),
      balanceNo: toNull(form.balanceNo),
      leastCount: parseOptionalNumber(form.leastCount),
      uomPrecision: precision,
      controlledRoom: form.controlledRoom,
      storageCondition: toNull(form.storageCondition),
      saleorderNo: toNull(form.saleorderNo),
      customerName: toNull(form.customerName),
      totalDispatchQty: parseOptionalNumber(form.totalDispatchQty),
      specimenCopy: form.specimenCopy,
      labelCopy: Number(form.labelCopy),
      outerLabel: form.outerLabel,
      remarks: toNull(form.remarks),
      containers: mappedContainers,
    };

    try {
      const saved = await saveBatch.mutateAsync({
        id: isEditMode ? numericBatchId : undefined,
        payload,
      });
      toast.success(
        isEditMode
          ? `Batch ${saved.batchNo} updated`
          : `Batch ${saved.batchNo} created with ${mappedContainers.length} containers`,
      );
      await navigate({ to: '/batches' });
    } catch (err) {
      if (err instanceof ApiError) {
        setFormError(err.detail);
      } else {
        setFormError('Unable to save batch. Please check your entries and try again.');
      }
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Button asChild variant="ghost" size="sm" className="-ml-2">
              <Link to="/batches">
                <ArrowLeft className="size-4" />
                Back to Batches
              </Link>
            </Button>
            {isEditMode && detailQuery.data && (
              <Badge variant={BATCH_STATUS_META[detailQuery.data.status].badgeVariant}>
                {BATCH_STATUS_META[detailQuery.data.status].label}
              </Badge>
            )}
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-foreground">
            {isEditMode
              ? `Edit Batch${detailQuery.data ? ` — ${detailQuery.data.batchNo}` : ''}`
              : 'New Production Batch'}
          </h1>
          <p className="text-sm text-muted-foreground">
            Enter batch details and container weights. Net weights calculate automatically using
            your chosen decimal precision.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Badge variant="cyan" className="font-mono-tabular">
            Precision: {precision} dp
          </Badge>
          <Badge variant="outline" className="font-mono-tabular">
            Total Net: {totalNetWeight.toFixed(precision)}
          </Badge>
        </div>
      </div>

      {/* Read-Only Lock Banner if status >= 3 */}
      {isLocked && detailQuery.data && (
        <Alert className="border-warning/40 bg-warning-soft text-foreground">
          <Lock className="size-4 text-warning" />
          <AlertTitle>Read-only after QA approval</AlertTitle>
          <AlertDescription>
            Batch <span className="font-mono-tabular font-semibold">{detailQuery.data.batchNo}</span>{' '}
            is <strong>{BATCH_STATUS_META[detailQuery.data.status].label}</strong>. Once QA
            approval is signed, batch details and container weights cannot be modified.
          </AlertDescription>
        </Alert>
      )}

      {formError && (
        <Alert variant="destructive">
          <AlertCircle className="size-4" />
          <AlertTitle>Please check your entries</AlertTitle>
          <AlertDescription>{formError}</AlertDescription>
        </Alert>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Section 1: Core Batch Metadata */}
        <Card>
          <CardHeader>
            <CardTitle>Batch &amp; Formulation Details</CardTitle>
            <CardDescription>
              Choose a QA-approved product and set balance calibration and decimal precision.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="batch-product">Product (QA Approved) *</Label>
              <Select
                value={form.productId || NONE_VALUE}
                disabled={isLocked}
                onValueChange={(val) => handleProductChange(val === NONE_VALUE ? '' : val)}
              >
                <SelectTrigger id="batch-product" className="w-full">
                  <SelectValue placeholder="Select approved product…" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE_VALUE}>Select approved product…</SelectItem>
                  {approvedProducts.length > 0 && (
                    <SelectGroup>
                      <SelectLabel>QA Approved Products</SelectLabel>
                      {approvedProducts.map((p) => (
                        <SelectItem key={p.id} value={String(p.id)}>
                          {p.code} — {p.name}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  )}
                  {unapprovedProducts.length > 0 && (
                    <SelectGroup>
                      <SelectLabel>Pending QA Approval</SelectLabel>
                      {unapprovedProducts.map((p) => (
                        <SelectItem
                          key={p.id}
                          value={String(p.id)}
                          disabled={approvedProducts.length > 0}
                        >
                          {p.code} — {p.name} (Pending QA)
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  )}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="batch-no">Batch / Lot No. *</Label>
              <Input
                id="batch-no"
                className="font-mono-tabular uppercase"
                value={form.batchNo}
                disabled={isLocked}
                onChange={(e) => setForm({ ...form, batchNo: e.target.value })}
                placeholder="SB26-001"
                required
              />
            </div>

            <div className="flex items-end pb-1">
              <label className="flex min-h-11 w-full cursor-pointer items-center gap-2.5 rounded-lg border border-input bg-surface px-3.5 text-sm font-medium text-foreground">
                <Checkbox
                  checked={form.isLot}
                  disabled={isLocked}
                  onCheckedChange={(checked) => setForm({ ...form, isLot: checked === true })}
                />
                <span>Treat as Lot No.</span>
              </label>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="batch-mfg">Mfg Date *</Label>
              <Input
                id="batch-mfg"
                type="date"
                className="font-mono-tabular"
                value={form.mfgDate}
                disabled={isLocked}
                onChange={(e) => setForm({ ...form, mfgDate: e.target.value })}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="batch-exp">Expiry Date</Label>
              <Input
                id="batch-exp"
                type="date"
                className="font-mono-tabular"
                value={form.expiryDate}
                disabled={isLocked}
                onChange={(e) => setForm({ ...form, expiryDate: e.target.value })}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="batch-retest">Retest Date</Label>
              <Input
                id="batch-retest"
                type="date"
                className="font-mono-tabular"
                value={form.retestDate}
                disabled={isLocked}
                onChange={(e) => setForm({ ...form, retestDate: e.target.value })}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="batch-size">Batch Size *</Label>
              <Input
                id="batch-size"
                type="text"
                inputMode="decimal"
                className="font-mono-tabular"
                value={form.batchSize}
                disabled={isLocked}
                onChange={(e) => setForm({ ...form, batchSize: e.target.value })}
                placeholder={(100).toFixed(precision)}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="batch-balance">Balance No.</Label>
              <Input
                id="batch-balance"
                className="font-mono-tabular"
                value={form.balanceNo}
                disabled={isLocked}
                onChange={(e) => setForm({ ...form, balanceNo: e.target.value })}
                placeholder="BAL-QA-04"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="batch-least-count">Least Count</Label>
              <Input
                id="batch-least-count"
                type="text"
                inputMode="decimal"
                className="font-mono-tabular"
                value={form.leastCount}
                disabled={isLocked}
                onChange={(e) => setForm({ ...form, leastCount: e.target.value })}
                placeholder="0.001"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="batch-precision">Weight Precision (1–4 dp) *</Label>
              <Select
                value={String(form.uomPrecision)}
                disabled={isLocked}
                onValueChange={(val) =>
                  setForm({ ...form, uomPrecision: Number(val) || 3 })
                }
              >
                <SelectTrigger id="batch-precision" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="1">1 decimal place (0.0)</SelectItem>
                  <SelectItem value="2">2 decimal places (0.00)</SelectItem>
                  <SelectItem value="3">3 decimal places (0.000)</SelectItem>
                  <SelectItem value="4">4 decimal places (0.0000)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="batch-label-copy">Label Copies *</Label>
              <Input
                id="batch-label-copy"
                type="number"
                min={1}
                max={20}
                className="font-mono-tabular"
                value={form.labelCopy}
                disabled={isLocked}
                onChange={(e) => setForm({ ...form, labelCopy: e.target.value })}
                required
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="batch-storage">Storage Condition</Label>
              <Input
                id="batch-storage"
                value={form.storageCondition}
                disabled={isLocked}
                onChange={(e) => setForm({ ...form, storageCondition: e.target.value })}
                placeholder="Store at 2–8°C protected from light and moisture"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="batch-so">Sale Order No.</Label>
              <Input
                id="batch-so"
                className="font-mono-tabular"
                value={form.saleorderNo}
                disabled={isLocked}
                onChange={(e) => setForm({ ...form, saleorderNo: e.target.value })}
                placeholder="SO-2026-0412"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="batch-customer">Customer Name</Label>
              <Input
                id="batch-customer"
                value={form.customerName}
                disabled={isLocked}
                onChange={(e) => setForm({ ...form, customerName: e.target.value })}
                placeholder="Client / Consignee name"
              />
            </div>

            <div className="flex flex-wrap items-center gap-4 sm:col-span-2 lg:col-span-4">
              <label className="flex min-h-10 cursor-pointer items-center gap-2 text-xs font-semibold text-foreground">
                <Checkbox
                  checked={form.controlledRoom}
                  disabled={isLocked}
                  onCheckedChange={(checked) =>
                    setForm({ ...form, controlledRoom: checked === true })
                  }
                />
                <span>Controlled Room Temperature (CRT)</span>
              </label>

              <label className="flex min-h-10 cursor-pointer items-center gap-2 text-xs font-semibold text-foreground">
                <Checkbox
                  checked={form.specimenCopy}
                  disabled={isLocked}
                  onCheckedChange={(checked) =>
                    setForm({ ...form, specimenCopy: checked === true })
                  }
                />
                <span>Specimen Copy</span>
              </label>

              <label className="flex min-h-10 cursor-pointer items-center gap-2 text-xs font-semibold text-foreground">
                <Checkbox
                  checked={form.outerLabel}
                  disabled={isLocked}
                  onCheckedChange={(checked) =>
                    setForm({ ...form, outerLabel: checked === true })
                  }
                />
                <span>Outer Label Required</span>
              </label>
            </div>

            <div className="space-y-1.5 sm:col-span-2 lg:col-span-4">
              <Label htmlFor="batch-remarks">Production Remarks</Label>
              <Textarea
                id="batch-remarks"
                rows={2}
                value={form.remarks}
                disabled={isLocked}
                onChange={(e) => setForm({ ...form, remarks: e.target.value })}
                placeholder="Optional production notes or special handling instructions…"
              />
            </div>
          </CardContent>
        </Card>

        {/* Section 2: Container Weight Grid */}
        <Card>
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Layers className="size-4 text-primary" aria-hidden="true" />
                <span>Containers &amp; Weights ({containers.length})</span>
              </CardTitle>
              <CardDescription>
                Net Weight = Gross − Tare, rounded to{' '}
                <span className="font-mono-tabular font-semibold text-foreground">
                  {precision}
                </span>{' '}
                decimal places.
              </CardDescription>
            </div>

            {!isLocked && (
              <div className="flex flex-wrap gap-2">
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => addContainers(10)}
                    >
                      <Plus className="size-3.5" />
                      Add 10
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>Append 10 numbered container rows at once</TooltipContent>
                </Tooltip>
                <Button
                  type="button"
                  variant="subtle"
                  size="sm"
                  onClick={() => addContainers(1)}
                >
                  <Plus className="size-3.5" />
                  Add Container
                </Button>
              </div>
            )}
          </CardHeader>

          <CardContent className="space-y-3">
            <div
              ref={scrollParentRef}
              className="max-h-[540px] overflow-y-auto rounded-xl border border-border bg-surface/50 p-2.5"
              data-testid="virtual-container-list"
            >
              <div
                style={{
                  height: `${rowVirtualizer.getTotalSize()}px`,
                  width: '100%',
                  position: 'relative',
                }}
              >
                {rowVirtualizer.getVirtualItems().map((virtualRow) => {
                  const row = containers[virtualRow.index];
                  if (!row) return null;

                  const tare = Number(row.tareWeight);
                  const gross = Number(row.grossWeight);
                  const hasBoth =
                    row.tareWeight.trim() !== '' &&
                    row.grossWeight.trim() !== '' &&
                    Number.isFinite(tare) &&
                    Number.isFinite(gross);
                  const invalidWeights = hasBoth && gross < tare;
                  const netDisplay =
                    hasBoth && !invalidWeights ? (gross - tare).toFixed(precision) : '—';

                  return (
                    <div
                      key={row.uid}
                      data-index={virtualRow.index}
                      ref={rowVirtualizer.measureElement}
                      style={{
                        position: 'absolute',
                        top: 0,
                        left: 0,
                        width: '100%',
                        transform: `translateY(${virtualRow.start}px)`,
                      }}
                      className="pb-2.5"
                    >
                      <div className="rounded-xl border border-border bg-card p-3 shadow-2xs">
                        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2">
                          <div className="flex items-center gap-2">
                            <span className="font-mono-tabular text-xs font-bold text-primary">
                              Row #{virtualRow.index + 1}
                            </span>
                            <Badge
                              variant={invalidWeights ? 'destructive' : 'cyan'}
                              className="font-mono-tabular"
                            >
                              Net: {netDisplay}
                            </Badge>
                            {invalidWeights && (
                              <span className="text-[11px] font-semibold text-destructive">
                                Gross &lt; Tare
                              </span>
                            )}
                          </div>

                          {!isLocked && containers.length > 1 && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => removeContainer(row.uid)}
                              aria-label={`Remove container row ${virtualRow.index + 1}`}
                              className="text-muted-foreground hover:text-destructive"
                            >
                              <Trash2 className="size-3.5" />
                              Remove
                            </Button>
                          )}
                        </div>

                        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-6">
                          <div className="space-y-1">
                            <Label
                              htmlFor={`cnt-no-${row.uid}`}
                              className="text-[11px] text-muted-foreground"
                            >
                              Container No. *
                            </Label>
                            <Input
                              id={`cnt-no-${row.uid}`}
                              className="min-h-10 font-mono-tabular text-xs"
                              value={row.containerNo}
                              disabled={isLocked}
                              onChange={(e) =>
                                updateContainer(row.uid, { containerNo: e.target.value })
                              }
                              required
                            />
                          </div>

                          <div className="space-y-1">
                            <Label
                              htmlFor={`cnt-type-${row.uid}`}
                              className="text-[11px] text-muted-foreground"
                            >
                              Container Type *
                            </Label>
                            <Select
                              value={String(row.containerType)}
                              disabled={isLocked}
                              onValueChange={(val) =>
                                updateContainer(row.uid, {
                                  containerType: Number(val) as ContainerTypeCode,
                                })
                              }
                            >
                              <SelectTrigger id={`cnt-type-${row.uid}`} className="min-h-10 w-full text-xs">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {([1, 2, 3, 4, 5, 6] as ContainerTypeCode[]).map((code) => (
                                  <SelectItem key={code} value={String(code)}>
                                    {code} — {CONTAINER_TYPE_LABELS[code]}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>

                          <div className="space-y-1">
                            <Label
                              htmlFor={`cnt-uom-${row.uid}`}
                              className="text-[11px] text-muted-foreground"
                            >
                              UOM *
                            </Label>
                            <Select
                              value={row.uomId || NONE_VALUE}
                              disabled={isLocked}
                              onValueChange={(val) =>
                                updateContainer(row.uid, {
                                  uomId: val === NONE_VALUE ? '' : val,
                                })
                              }
                            >
                              <SelectTrigger id={`cnt-uom-${row.uid}`} className="min-h-10 w-full text-xs">
                                <SelectValue placeholder="Select…" />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value={NONE_VALUE}>Select…</SelectItem>
                                {(uomsQuery.data ?? []).map((u) => (
                                  <SelectItem key={u.id} value={String(u.id)}>
                                    {u.code}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>

                          <div className="space-y-1">
                            <Label
                              htmlFor={`cnt-tare-${row.uid}`}
                              className="text-[11px] text-muted-foreground"
                            >
                              Tare Weight *
                            </Label>
                            <Input
                              id={`cnt-tare-${row.uid}`}
                              type="text"
                              inputMode="decimal"
                              className="min-h-10 font-mono-tabular text-xs"
                              value={row.tareWeight}
                              disabled={isLocked}
                              onChange={(e) =>
                                updateContainer(row.uid, { tareWeight: e.target.value })
                              }
                              placeholder={(0).toFixed(precision)}
                              required
                            />
                          </div>

                          <div className="space-y-1">
                            <Label
                              htmlFor={`cnt-gross-${row.uid}`}
                              className="text-[11px] text-muted-foreground"
                            >
                              Gross Weight *
                            </Label>
                            <Input
                              id={`cnt-gross-${row.uid}`}
                              type="text"
                              inputMode="decimal"
                              className={cn(
                                'min-h-10 font-mono-tabular text-xs',
                                invalidWeights && 'border-destructive focus-visible:border-destructive',
                              )}
                              value={row.grossWeight}
                              disabled={isLocked}
                              onChange={(e) =>
                                updateContainer(row.uid, { grossWeight: e.target.value })
                              }
                              placeholder={(25).toFixed(precision)}
                              required
                            />
                          </div>

                          <div className="space-y-1">
                            <Label
                              htmlFor={`cnt-seal-${row.uid}`}
                              className="text-[11px] text-muted-foreground"
                            >
                              Seal / AR No.
                            </Label>
                            <Input
                              id={`cnt-seal-${row.uid}`}
                              className="min-h-10 font-mono-tabular text-xs"
                              value={row.sealNo}
                              disabled={isLocked}
                              onChange={(e) =>
                                updateContainer(row.uid, { sealNo: e.target.value })
                              }
                              placeholder="SEAL-001"
                            />
                          </div>

                          <div className="space-y-1 lg:col-span-2">
                            <Label
                              htmlFor={`cnt-inner-${row.uid}`}
                              className="text-[11px] text-muted-foreground"
                            >
                              Inner Bag
                            </Label>
                            <Input
                              id={`cnt-inner-${row.uid}`}
                              className="min-h-9 text-xs"
                              value={row.innerBag}
                              disabled={isLocked}
                              onChange={(e) =>
                                updateContainer(row.uid, { innerBag: e.target.value })
                              }
                              placeholder="LDPE food-grade liner"
                            />
                          </div>

                          <div className="space-y-1 lg:col-span-2">
                            <Label
                              htmlFor={`cnt-mid-${row.uid}`}
                              className="text-[11px] text-muted-foreground"
                            >
                              Middle Bag
                            </Label>
                            <Input
                              id={`cnt-mid-${row.uid}`}
                              className="min-h-9 text-xs"
                              value={row.middleBag}
                              disabled={isLocked}
                              onChange={(e) =>
                                updateContainer(row.uid, { middleBag: e.target.value })
                              }
                              placeholder="Black opaque secondary bag"
                            />
                          </div>

                          <div className="space-y-1 lg:col-span-2">
                            <Label
                              htmlFor={`cnt-outer-${row.uid}`}
                              className="text-[11px] text-muted-foreground"
                            >
                              Outer Bag / Size
                            </Label>
                            <Input
                              id={`cnt-outer-${row.uid}`}
                              className="min-h-9 text-xs"
                              value={row.outerBag}
                              disabled={isLocked}
                              onChange={(e) =>
                                updateContainer(row.uid, { outerBag: e.target.value })
                              }
                              placeholder="HDPE drum / fiberboard"
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Action Footer */}
        <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <Button asChild variant="outline">
            <Link to="/batches">Cancel</Link>
          </Button>

          {!isLocked && (
            <Button type="submit" disabled={saveBatch.isPending}>
              <Save className="size-4" />
              {saveBatch.isPending
                ? 'Saving Batch…'
                : isEditMode
                  ? 'Save Changes'
                  : 'Create Batch'}
            </Button>
          )}
        </div>
      </form>
    </div>
  );
}
