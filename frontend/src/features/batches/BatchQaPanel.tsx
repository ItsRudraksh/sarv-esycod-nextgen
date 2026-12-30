import { useEffect, useMemo, useState } from 'react';
import { Link } from '@tanstack/react-router';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  ClipboardCheck,
  FileSignature,
  Lock,
  PackageCheck,
  Pencil,
  Printer,
  ScanLine,
  Save,
  Send,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { ApiError } from '../../lib/api';
import {
  BATCH_STATUS_META,
  CONTAINER_TYPE_LABELS,
  type BatchChecklistItem,
  type BatchStatusCode,
  type ESignaturePayload,
} from '../../lib/types';
import { isPhaseEnabled } from '../../lib/runtimeConfig';
import { cn, formatDate, formatDateTime } from '../../lib/utils';
import { useCurrentUser } from '../auth/authQueries';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import {
  useApproveBatch,
  useBatchChecklists,
  useBatchDetail,
  useSaveBatchChecklists,
  useScrapBatch,
  useSubmitBatchForQa,
  useUpdateQaContainers,
} from './batchQueries';
import { ESignatureModal, type ESignatureActionType } from './ESignatureModal';

export interface BatchQaPanelProps {
  batchId: number;
  onClose?: () => void;
  inSheet?: boolean;
}

interface QaContainerDraft {
  id: number;
  grossWeightQa: string;
  sealNo: string;
  isApproved: boolean;
}

interface ChecklistDraft {
  value: string | string[];
  remarks: string;
}

const STEPPER_STAGES: Array<{ code: BatchStatusCode; label: string }> = [
  { code: 1, label: 'Production' },
  { code: 2, label: 'For QA' },
  { code: 3, label: 'Approved' },
  { code: 4, label: 'Verified' },
];

const NONE_VALUE = '__none__';
const DEFAULT_TOLERANCE_RATIO = 0.005;

function formatWeight(value: number | null | undefined, precision: number): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  return value.toFixed(Math.min(4, Math.max(1, precision)));
}

export function BatchQaPanel({ batchId, onClose, inSheet = false }: BatchQaPanelProps) {
  const { data: user } = useCurrentUser();
  const detailQuery = useBatchDetail(batchId);
  const checklistsQuery = useBatchChecklists(batchId);

  const updateQaContainers = useUpdateQaContainers();
  const saveBatchChecklists = useSaveBatchChecklists();
  const submitForQa = useSubmitBatchForQa();
  const approveBatch = useApproveBatch();
  const scrapBatch = useScrapBatch();

  const batch = detailQuery.data;

  const [activeTab, setActiveTab] = useState('containers');
  const [qaDrafts, setQaDrafts] = useState<Record<number, QaContainerDraft>>({});
  const [checklistDrafts, setChecklistDrafts] = useState<Record<number, ChecklistDraft>>({});
  const [esigAction, setEsigAction] = useState<ESignatureActionType | null>(null);

  const checklistItems: BatchChecklistItem[] = useMemo(() => {
    if (checklistsQuery.data && checklistsQuery.data.length > 0) {
      return checklistsQuery.data;
    }
    return batch?.checklistResponses ?? [];
  }, [checklistsQuery.data, batch?.checklistResponses]);

  useEffect(() => {
    if (!batch) return;
    const next: Record<number, QaContainerDraft> = {};
    for (const c of batch.containers) {
      next[c.id] = {
        id: c.id,
        grossWeightQa:
          c.grossWeightQa !== null && c.grossWeightQa !== undefined
            ? String(c.grossWeightQa)
            : '',
        sealNo: c.sealNo ?? '',
        isApproved: c.isApproved,
      };
    }
    setQaDrafts(next);
  }, [batch]);

  useEffect(() => {
    if (checklistItems.length === 0) return;
    const next: Record<number, ChecklistDraft> = {};
    for (const item of checklistItems) {
      next[item.checklistId] = {
        value:
          item.value !== null && item.value !== undefined
            ? item.value
            : item.inputType === 'MULTI_CHOICE'
              ? []
              : '',
        remarks: item.remarks ?? '',
      };
    }
    setChecklistDrafts(next);
  }, [checklistItems]);

  const canSubmitQa = Boolean(user && user.groupCode !== 'VIEW_ONLY');
  const canQaEvaluate = Boolean(
    user &&
      (user.groupCode === 'ADMIN' ||
        user.groupCode === 'MANAGER' ||
        user.canApproveCoa ||
        user.canAddChecklist),
  );
  const canApproveBatch = Boolean(
    user &&
      (user.groupCode === 'ADMIN' || user.groupCode === 'MANAGER' || user.canApproveCoa),
  );
  const canScrapBatch = Boolean(
    user && (user.groupCode === 'ADMIN' || user.groupCode === 'MANAGER'),
  );

  async function handleSaveQaContainers() {
    if (!batch) return;
    const containers = batch.containers.map((c) => {
      const draft = qaDrafts[c.id];
      const rawGwq = draft?.grossWeightQa.trim() ?? '';
      const parsedGwq = rawGwq === '' ? null : Number(rawGwq);
      return {
        id: c.id,
        grossWeightQa: parsedGwq !== null && Number.isFinite(parsedGwq) ? parsedGwq : null,
        sealNo: draft?.sealNo.trim() || null,
        isApproved: Boolean(draft?.isApproved),
      };
    });

    try {
      await updateQaContainers.mutateAsync({
        id: batch.id,
        payload: { containers },
      });
      toast.success('QA container weights & seals saved');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.detail : 'Failed to save QA container weights.');
    }
  }

  async function handleSaveChecklist() {
    if (!batch) return;
    const responses = checklistItems
      .map((item) => {
        const draft = checklistDrafts[item.checklistId];
        if (!draft) return null;
        const hasValue = Array.isArray(draft.value)
          ? draft.value.length > 0
          : draft.value.trim().length > 0;
        if (!hasValue) return null;
        return {
          checklistId: item.checklistId,
          value: draft.value,
          remarks: draft.remarks.trim() || null,
        };
      })
      .filter((entry): entry is NonNullable<typeof entry> => entry !== null);

    if (responses.length === 0) {
      toast.error('Select at least one checklist response before saving.');
      return;
    }

    try {
      await saveBatchChecklists.mutateAsync({
        batchId: batch.id,
        payload: { responses },
      });
      toast.success('QA checklist responses saved');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.detail : 'Failed to save checklist responses.');
    }
  }

  async function handleESignConfirm(payload: ESignaturePayload) {
    if (!batch || !esigAction) return;
    if (esigAction === 'submit-qa') {
      await submitForQa.mutateAsync({ id: batch.id, payload });
      toast.success(`Batch ${batch.batchNo} submitted for QA review`);
    } else if (esigAction === 'approve') {
      await approveBatch.mutateAsync({ id: batch.id, payload });
      toast.success(`Batch ${batch.batchNo} approved under 21 CFR Part 11`);
    } else if (esigAction === 'scrap') {
      await scrapBatch.mutateAsync({ id: batch.id, payload });
      toast.success(`Batch ${batch.batchNo} marked as scrapped`);
    }
  }

  if (detailQuery.isLoading) {
    return (
      <div className="space-y-4 p-4">
        <Skeleton className="h-8 w-48 rounded-lg" />
        <Skeleton className="h-16 w-full rounded-xl" />
        <Skeleton className="h-44 w-full rounded-xl" />
      </div>
    );
  }

  if (detailQuery.isError || !batch) {
    return (
      <div className="p-4">
        <Alert variant="destructive">
          <AlertCircle className="size-4" />
          <AlertTitle>Couldn&apos;t load batch details</AlertTitle>
          <AlertDescription>
            Select another batch or refresh the page to try again.
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  const statusMeta = BATCH_STATUS_META[batch.status];
  const isLocked = batch.status >= 3;
  const isScrapped = batch.status === 5;
  const isQaEditable = batch.status === 2 && canQaEvaluate;
  const isChecklistEditable = (batch.status === 1 || batch.status === 2) && canQaEvaluate;
  const precision = batch.uomPrecision ?? 3;

  return (
    <div className="flex h-full min-h-0 min-w-0 flex-1 flex-col bg-card">
      {/* Header */}
      <div className="shrink-0 border-b border-border px-4 py-3.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono-tabular text-base font-extrabold tracking-tight text-foreground">
                {batch.batchNo}
              </span>
              {batch.isLot && <Badge variant="outline">LOT</Badge>}
              <Badge variant={statusMeta.badgeVariant}>{statusMeta.label}</Badge>
            </div>
            <p className="truncate text-xs font-medium text-muted-foreground">
              <span className="font-mono-tabular font-semibold text-primary">
                {batch.productCode}
              </span>{' '}
              · {batch.productName}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {!isLocked && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button asChild variant="outline" size="sm">
                    <Link to="/batches/$batchId/edit" params={{ batchId: String(batch.id) }}>
                      <Pencil className="size-3.5" />
                      Edit
                    </Link>
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Edit batch metadata and containers</TooltipContent>
              </Tooltip>
            )}
            {onClose && !inSheet && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={onClose}
                    aria-label="Close QA inspection panel"
                  >
                    <X className="size-4" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Close panel</TooltipContent>
              </Tooltip>
            )}
          </div>
        </div>

        {/* Lifecycle Stepper */}
        <div className="mt-3.5">
          {isScrapped ? (
            <div className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive-soft px-3 py-2 text-xs text-destructive">
              <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <span className="font-bold">Batch Scrapped</span>
                {batch.scrapReason && (
                  <span className="ml-1.5 text-destructive/90">— {batch.scrapReason}</span>
                )}
              </div>
            </div>
          ) : (
            <ol aria-label="Batch workflow status" className="grid grid-cols-4 gap-1.5">
              {STEPPER_STAGES.map((stage) => {
                const completed = batch.status > stage.code;
                const current = batch.status === stage.code;
                return (
                  <li
                    key={stage.code}
                    className={cn(
                      'flex flex-col items-center rounded-lg border px-1.5 py-1.5 text-center transition-colors',
                      current
                        ? 'border-primary bg-sarv-cyan-soft text-primary'
                        : completed
                          ? 'border-success/30 bg-success-soft text-success'
                          : 'border-border bg-surface text-muted-foreground',
                    )}
                  >
                    <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider">
                      {completed ? (
                        <Check className="size-3" aria-hidden="true" />
                      ) : (
                        <span className="font-mono-tabular">{stage.code}</span>
                      )}
                      <span className="truncate">{stage.label}</span>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </div>

        {/* Compact Clinical Metadata Strip */}
        <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1.5 rounded-lg border border-border bg-surface px-3 py-2 text-xs sm:grid-cols-4">
          <div>
            <dt className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              Batch Size
            </dt>
            <dd className="font-mono-tabular font-bold text-foreground">
              {formatWeight(batch.batchSize, precision)}
            </dd>
          </div>
          <div>
            <dt className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              Mfg Date
            </dt>
            <dd className="font-mono-tabular font-medium text-foreground">
              {formatDate(batch.mfgDate)}
            </dd>
          </div>
          <div>
            <dt className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              Exp / Retest
            </dt>
            <dd className="font-mono-tabular font-medium text-foreground">
              {batch.expiryDate ? formatDate(batch.expiryDate) : formatDate(batch.retestDate)}
            </dd>
          </div>
          <div>
            <dt className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              Precision
            </dt>
            <dd className="font-mono-tabular font-medium text-foreground">
              {precision} dp{batch.balanceNo ? ` · ${batch.balanceNo}` : ''}
            </dd>
          </div>
        </dl>

        {/* Direct Print Center & QR Scanner Action Strip for Approved / Verified Batches */}
        {isPhaseEnabled(3) && (batch.status === 3 || batch.status === 4) && (
          <div
            data-testid="qa-panel-print-strip"
            className="mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-primary/25 bg-sarv-cyan-soft/45 px-3 py-2"
          >
            <Button asChild size="sm" className="min-h-9 flex-1 sm:flex-none">
              <Link to="/batches/$batchId/print" params={{ batchId: String(batch.id) }}>
                <Printer className="size-3.5" aria-hidden="true" />
                Print Center
              </Link>
            </Button>
            <Button asChild variant="outline" size="sm" className="min-h-9 flex-1 bg-background sm:flex-none">
              <Link to="/batches/$batchId/scan" params={{ batchId: String(batch.id) }}>
                <ScanLine className="size-3.5" aria-hidden="true" />
                QR Scanner
              </Link>
            </Button>
          </div>
        )}
      </div>

      {/* Scrollable Tabbed Body */}
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3.5">
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList className="w-full justify-start">
            <TabsTrigger value="containers">
              <PackageCheck className="size-3.5" aria-hidden="true" />
              Containers ({batch.containers.length})
            </TabsTrigger>
            <TabsTrigger value="checklist">
              <ClipboardCheck className="size-3.5" aria-hidden="true" />
              Checklist ({checklistItems.length})
            </TabsTrigger>
            <TabsTrigger value="signatures">
              <FileSignature className="size-3.5" aria-hidden="true" />
              Signatures ({batch.signatures.length})
            </TabsTrigger>
          </TabsList>

          {/* TAB 1: CONTAINERS & GWQ */}
          <TabsContent value="containers" className="mt-3 space-y-3">
            {isLocked && (
              <div className="flex items-center gap-2 rounded-lg border border-border bg-surface px-3 py-2 text-xs text-muted-foreground">
                <Lock className="size-3.5 shrink-0 text-primary" aria-hidden="true" />
                <span>Container weights are locked because this batch is {statusMeta.label}.</span>
              </div>
            )}

            {batch.containers.length === 0 ? (
              <Empty className="py-8">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <PackageCheck className="size-5" aria-hidden="true" />
                  </EmptyMedia>
                  <EmptyTitle>No containers yet</EmptyTitle>
                  <EmptyDescription>
                    Edit this batch to add drum or container weights.
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            ) : (
              <div className="space-y-2.5">
                {batch.containers.map((container) => {
                  const draft = qaDrafts[container.id] ?? {
                    id: container.id,
                    grossWeightQa:
                      container.grossWeightQa !== null ? String(container.grossWeightQa) : '',
                    sealNo: container.sealNo ?? '',
                    isApproved: container.isApproved,
                  };

                  const parsedGwq =
                    draft.grossWeightQa.trim() !== '' ? Number(draft.grossWeightQa) : null;
                  const liveDeviation =
                    parsedGwq !== null && Number.isFinite(parsedGwq)
                      ? parsedGwq - container.grossWeight
                      : container.gwqDeviation;

                  const liveWithinTolerance =
                    parsedGwq !== null && Number.isFinite(parsedGwq)
                      ? Math.abs(parsedGwq - container.grossWeight) <=
                        Math.max(
                          batch.leastCount ?? 0,
                          container.grossWeight * DEFAULT_TOLERANCE_RATIO,
                        )
                      : container.gwqWithinTolerance;

                  return (
                    <div
                      key={container.id}
                      className="space-y-2.5 rounded-xl border border-border bg-surface/60 p-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-mono-tabular text-xs font-bold text-foreground">
                              #{container.containerNo}
                            </span>
                            <span className="text-[11px] text-muted-foreground">
                              {CONTAINER_TYPE_LABELS[container.containerType]}
                            </span>
                            {container.uomCode && (
                              <Badge variant="outline" className="px-1.5 py-0 text-[10px]">
                                {container.uomCode}
                              </Badge>
                            )}
                          </div>
                          <p
                            className="mt-0.5 truncate font-mono-tabular text-[11px] text-primary"
                            title="19-char SSCC"
                          >
                            SSCC: {container.sscc}
                          </p>
                        </div>

                        {liveWithinTolerance !== null && liveWithinTolerance !== undefined && (
                          <Badge variant={liveWithinTolerance ? 'success' : 'destructive'}>
                            {liveWithinTolerance ? 'Within Tol.' : 'Out of Tol.'}
                            {liveDeviation !== null && liveDeviation !== undefined && (
                              <span className="font-mono-tabular">
                                ({liveDeviation >= 0 ? '+' : ''}
                                {formatWeight(liveDeviation, precision)})
                              </span>
                            )}
                          </Badge>
                        )}
                      </div>

                      <div className="grid grid-cols-3 gap-2 rounded-lg border border-border bg-background px-2.5 py-1.5 text-center">
                        <div>
                          <p className="text-[10px] font-semibold uppercase text-muted-foreground">
                            Tare
                          </p>
                          <p className="font-mono-tabular text-xs font-semibold text-foreground">
                            {formatWeight(container.tareWeight, precision)}
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] font-semibold uppercase text-muted-foreground">
                            Gross
                          </p>
                          <p className="font-mono-tabular text-xs font-semibold text-foreground">
                            {formatWeight(container.grossWeight, precision)}
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] font-semibold uppercase text-muted-foreground">
                            Net
                          </p>
                          <p className="font-mono-tabular text-xs font-bold text-primary">
                            {formatWeight(container.netWeight, precision)}
                          </p>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <div className="space-y-1">
                          <label
                            htmlFor={`gwq-${container.id}`}
                            className="text-[11px] font-semibold text-muted-foreground"
                          >
                            Gross Weight QA (GWQ)
                          </label>
                          <Input
                            id={`gwq-${container.id}`}
                            type="text"
                            inputMode="decimal"
                            className="min-h-10 font-mono-tabular text-xs"
                            value={draft.grossWeightQa}
                            disabled={!isQaEditable}
                            placeholder={formatWeight(container.grossWeight, precision)}
                            onChange={(e) =>
                              setQaDrafts((prev) => ({
                                ...prev,
                                [container.id]: { ...draft, grossWeightQa: e.target.value },
                              }))
                            }
                          />
                        </div>

                        <div className="space-y-1">
                          <label
                            htmlFor={`seal-${container.id}`}
                            className="text-[11px] font-semibold text-muted-foreground"
                          >
                            QA Seal No.
                          </label>
                          <Input
                            id={`seal-${container.id}`}
                            type="text"
                            className="min-h-10 font-mono-tabular text-xs"
                            value={draft.sealNo}
                            disabled={!isQaEditable}
                            placeholder="SEAL-001"
                            onChange={(e) =>
                              setQaDrafts((prev) => ({
                                ...prev,
                                [container.id]: { ...draft, sealNo: e.target.value },
                              }))
                            }
                          />
                        </div>
                      </div>

                      <label className="flex min-h-9 cursor-pointer items-center gap-2 text-xs font-medium text-foreground">
                        <Checkbox
                          checked={draft.isApproved}
                          disabled={!isQaEditable}
                          onCheckedChange={(checked) =>
                            setQaDrafts((prev) => ({
                              ...prev,
                              [container.id]: { ...draft, isApproved: checked === true },
                            }))
                          }
                        />
                        <span>QA Container Verified &amp; Approved</span>
                      </label>
                    </div>
                  );
                })}
              </div>
            )}

            {isQaEditable && batch.containers.length > 0 && (
              <div className="flex justify-end pt-1">
                <Button
                  type="button"
                  size="sm"
                  onClick={handleSaveQaContainers}
                  disabled={updateQaContainers.isPending}
                >
                  <Save className="size-3.5" />
                  {updateQaContainers.isPending ? 'Saving QA Weights…' : 'Save QA Weights'}
                </Button>
              </div>
            )}
          </TabsContent>

          {/* TAB 2: QA CHECKLIST EVALUATOR */}
          <TabsContent value="checklist" className="mt-3 space-y-3">
            {checklistsQuery.isLoading ? (
              <div className="space-y-2.5">
                {[1, 2, 3].map((n) => (
                  <Skeleton key={n} className="h-24 w-full rounded-xl" />
                ))}
              </div>
            ) : checklistItems.length === 0 ? (
              <Empty className="py-8">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <ClipboardCheck className="size-5" aria-hidden="true" />
                  </EmptyMedia>
                  <EmptyTitle>No active QA checklists</EmptyTitle>
                  <EmptyDescription>
                    Add templates under QA Checklists to evaluate batches here.
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            ) : (
              <div className="space-y-3">
                {checklistItems.map((item) => {
                  const draft = checklistDrafts[item.checklistId] ?? {
                    value: item.inputType === 'MULTI_CHOICE' ? [] : '',
                    remarks: '',
                  };

                  return (
                    <div
                      key={item.checklistId}
                      className="space-y-2.5 rounded-xl border border-border bg-surface/60 p-3"
                    >
                      <div>
                        <p className="text-xs font-bold text-foreground">{item.name}</p>
                        {item.description && (
                          <p className="mt-0.5 text-[11px] text-muted-foreground">
                            {item.description}
                          </p>
                        )}
                      </div>

                      {item.inputType === 'YES_NO_NA' && (
                        <div className="grid grid-cols-3 gap-1.5" role="group" aria-label={item.name}>
                          {(['YES', 'NO', 'N/A'] as const).map((choice) => {
                            const selected = draft.value === choice;
                            return (
                              <button
                                key={choice}
                                type="button"
                                disabled={!isChecklistEditable}
                                onClick={() =>
                                  setChecklistDrafts((prev) => ({
                                    ...prev,
                                    [item.checklistId]: { ...draft, value: choice },
                                  }))
                                }
                                className={cn(
                                  'min-h-10 rounded-lg border text-xs font-bold transition-colors disabled:opacity-60',
                                  selected
                                    ? choice === 'NO'
                                      ? 'border-destructive bg-destructive-soft text-destructive'
                                      : 'border-primary bg-sarv-cyan-soft text-primary'
                                    : 'border-border bg-background text-muted-foreground hover:bg-surface-subtle hover:text-foreground',
                                )}
                              >
                                {choice}
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {item.inputType === 'DROPDOWN' && (
                        <Select
                          disabled={!isChecklistEditable}
                          value={typeof draft.value === 'string' && draft.value ? draft.value : NONE_VALUE}
                          onValueChange={(val) =>
                            setChecklistDrafts((prev) => ({
                              ...prev,
                              [item.checklistId]: {
                                ...draft,
                                value: val === NONE_VALUE ? '' : val,
                              },
                            }))
                          }
                        >
                          <SelectTrigger className="w-full" aria-label={item.name}>
                            <SelectValue placeholder="Select option…" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value={NONE_VALUE}>Select option…</SelectItem>
                            {(item.options ?? []).map((opt) => (
                              <SelectItem key={opt} value={opt}>
                                {opt}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      )}

                      {item.inputType === 'MULTI_CHOICE' && (
                        <div className="space-y-1.5">
                          {(item.options ?? []).map((opt) => {
                            const selectedList = Array.isArray(draft.value) ? draft.value : [];
                            const checked = selectedList.includes(opt);
                            return (
                              <label
                                key={opt}
                                className="flex min-h-9 cursor-pointer items-center gap-2 rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs text-foreground"
                              >
                                <Checkbox
                                  checked={checked}
                                  disabled={!isChecklistEditable}
                                  onCheckedChange={(isChecked) => {
                                    const nextList =
                                      isChecked === true
                                        ? [...selectedList, opt]
                                        : selectedList.filter((v) => v !== opt);
                                    setChecklistDrafts((prev) => ({
                                      ...prev,
                                      [item.checklistId]: { ...draft, value: nextList },
                                    }));
                                  }}
                                />
                                <span>{opt}</span>
                              </label>
                            );
                          })}
                        </div>
                      )}

                      <Input
                        type="text"
                        className="min-h-9 text-xs"
                        placeholder="Optional QA notes…"
                        disabled={!isChecklistEditable}
                        value={draft.remarks}
                        onChange={(e) =>
                          setChecklistDrafts((prev) => ({
                            ...prev,
                            [item.checklistId]: { ...draft, remarks: e.target.value },
                          }))
                        }
                      />
                    </div>
                  );
                })}

                {isChecklistEditable && (
                  <div className="flex justify-end pt-1">
                    <Button
                      type="button"
                      size="sm"
                      onClick={handleSaveChecklist}
                      disabled={saveBatchChecklists.isPending}
                    >
                      <Save className="size-3.5" />
                      {saveBatchChecklists.isPending ? 'Saving Checklist…' : 'Save Checklist'}
                    </Button>
                  </div>
                )}
              </div>
            )}
          </TabsContent>

          {/* TAB 3: IMMUTABLE 21 CFR PART 11 SIGNATURES */}
          <TabsContent value="signatures" className="mt-3 space-y-2.5">
            {batch.signatures.length === 0 ? (
              <Empty className="py-8">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <FileSignature className="size-5" aria-hidden="true" />
                  </EmptyMedia>
                  <EmptyTitle>No signatures yet</EmptyTitle>
                  <EmptyDescription>
                    Electronic signatures appear here after QA submission, approval, or scrap.
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            ) : (
              batch.signatures.map((sig) => (
                <div
                  key={sig.id}
                  className="space-y-1.5 rounded-xl border border-border bg-surface/60 p-3 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Badge
                      variant={
                        sig.actionType.includes('SCRAP')
                          ? 'destructive'
                          : sig.actionType.includes('QA')
                            ? 'success'
                            : 'cyan'
                      }
                    >
                      {sig.actionType}
                    </Badge>
                    <span className="font-mono-tabular text-[11px] text-muted-foreground">
                      {formatDateTime(sig.signedAt)}
                    </span>
                  </div>
                  <p className="font-bold text-foreground">
                    {sig.actorName}{' '}
                    <span className="font-mono-tabular font-normal text-muted-foreground">
                      ({sig.actorEmail})
                    </span>
                  </p>
                  <p className="leading-relaxed text-foreground/90">{sig.meaning}</p>
                  {sig.reason && (
                    <p className="rounded-md border border-border bg-background px-2.5 py-1.5 text-[11px] text-muted-foreground">
                      <strong className="text-foreground">Reason:</strong> {sig.reason}
                    </p>
                  )}
                  <div className="rounded-md bg-background px-2.5 py-1.5">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                      SHA-256 Record Digest
                    </p>
                    <p className="mt-0.5 break-all font-mono-tabular text-[10px] text-primary">
                      {sig.recordSha256}
                    </p>
                  </div>
                </div>
              ))
            )}
          </TabsContent>
        </Tabs>
      </div>

      {/* Workflow Footer */}
      {!isScrapped && batch.status !== 4 && (
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-border bg-surface px-4 py-3">
          <div className="flex flex-wrap items-center gap-2">
            {batch.status === 1 && canSubmitQa && (
              <Button
                type="button"
                size="sm"
                onClick={() => setEsigAction('submit-qa')}
              >
                <Send className="size-3.5" />
                Submit for QA
              </Button>
            )}

            {batch.status === 2 && canApproveBatch && (
              <Button
                type="button"
                size="sm"
                onClick={() => setEsigAction('approve')}
              >
                <ShieldCheck className="size-3.5" />
                Approve Batch
              </Button>
            )}

            {batch.status === 3 && (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-success">
                <CheckCircle2 className="size-4" aria-hidden="true" />
                QA Approved — Ready to Print Labels
              </span>
            )}
          </div>

          {canScrapBatch && (batch.status === 1 || batch.status === 2 || batch.status === 3) && (
            <Button
              type="button"
              variant="destructive"
              size="sm"
              onClick={() => setEsigAction('scrap')}
            >
              <Trash2 className="size-3.5" />
              Scrap Batch
            </Button>
          )}
        </div>
      )}

      {esigAction && (
        <ESignatureModal
          open={Boolean(esigAction)}
          onOpenChange={(open) => {
            if (!open) setEsigAction(null);
          }}
          actionType={esigAction}
          batchNo={batch.batchNo}
          productName={batch.productName}
          isSubmitting={
            submitForQa.isPending || approveBatch.isPending || scrapBatch.isPending
          }
          onConfirm={handleESignConfirm}
        />
      )}
    </div>
  );
}
