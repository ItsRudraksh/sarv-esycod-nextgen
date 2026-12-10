import { useMemo, useState } from 'react';
import { Link, useParams } from '@tanstack/react-router';
import {
  ArrowLeft,
  Check,
  Copy,
  ExternalLink,
  FileDown,
  FileText,
  Printer,
  QrCode,
  ScanLine,
  ShieldCheck,
} from 'lucide-react';
import { toast } from 'sonner';
import { ApiError } from '../../lib/api';
import {
  BATCH_STATUS_META,
  type ESignaturePayload,
  type PrintType,
} from '../../lib/types';
import { formatDate, formatDateTime } from '../../lib/utils';
import { useCurrentUser } from '../auth/authQueries';
import { useBatchDetail } from '../batches/batchQueries';
import { ESignatureModal } from '../batches/ESignatureModal';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../components/ui/card';
import { usePrintDocument, usePrintEvents, useQrPayloads } from './printQueries';

export function PrintCenterPage() {
  const params = useParams({ strict: false }) as { batchId?: string };
  const batchId = Number(params.batchId);

  const { data: user } = useCurrentUser();
  const detailQuery = useBatchDetail(Number.isFinite(batchId) ? batchId : null);
  const eventsQuery = usePrintEvents(Number.isFinite(batchId) ? batchId : null);
  const qrPayloadsQuery = useQrPayloads(Number.isFinite(batchId) ? batchId : null);
  const printMutation = usePrintDocument();

  const [specimenMode, setSpecimenMode] = useState(false);
  const [reprintPendingType, setReprintPendingType] = useState<PrintType | null>(null);
  const [copiedId, setCopiedId] = useState<number | null>(null);

  const batch = detailQuery.data;
  const events = eventsQuery.data ?? [];
  const qrPayloads = qrPayloadsQuery.data ?? [];

  const canPrintLabel = Boolean(user && (user.groupCode === 'ADMIN' || user.canPrintLabel));
  const canPrintPacking = Boolean(user && (user.groupCode === 'ADMIN' || user.canPrintPacking));

  const priorCountByType = useMemo(() => {
    const map: Record<PrintType, number> = {
      LABEL_PDF: 0,
      LABEL_ZPL: 0,
      PACKING_SLIP: 0,
    };
    for (const ev of events) {
      map[ev.printType] = (map[ev.printType] ?? 0) + 1;
    }
    return map;
  }, [events]);

  const effectiveSpecimen = specimenMode || batch?.status === 2;
  const labelCopyCount = priorCountByType.LABEL_PDF;
  const liveWatermark = effectiveSpecimen
    ? 'SPECIMEN'
    : labelCopyCount >= 1
      ? `REPRINT #${labelCopyCount}`
      : 'CONTROLLED COPY';

  async function triggerPrint(printType: PrintType) {
    if (!batch) return;
    const isReprint = !effectiveSpecimen && priorCountByType[printType] >= 1;
    if (isReprint) {
      setReprintPendingType(printType);
      return;
    }
    try {
      const res = await printMutation.mutateAsync({
        batchId: batch.id,
        payload: {
          printType,
          specimenCopy: effectiveSpecimen,
        },
      });
      toast.success(`Downloaded ${res.filename} (${res.watermark}, Copy #${res.copyNumber})`);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.detail : 'Failed to generate print document.');
    }
  }

  async function handleReprintConfirm(esig: ESignaturePayload) {
    if (!batch || !reprintPendingType) return;
    const res = await printMutation.mutateAsync({
      batchId: batch.id,
      payload: {
        printType: reprintPendingType,
        specimenCopy: false,
        password: esig.password,
        meaning: esig.meaning,
        reprintReason: esig.reason ?? '',
      },
    });
    toast.success(`Reprint authorized: ${res.filename} (${res.watermark})`);
    setReprintPendingType(null);
  }

  async function copyPayload(containerId: number, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(containerId);
      toast.success('Signed Ed25519 QR payload copied');
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      toast.error('Clipboard write unavailable in this browser context');
    }
  }

  if (detailQuery.isLoading) {
    return (
      <div className="space-y-4 p-4 sm:p-6">
        <div className="h-9 w-56 animate-pulse rounded-lg bg-surface-subtle" />
        <div className="h-64 animate-pulse rounded-xl bg-surface-subtle" />
      </div>
    );
  }

  if (detailQuery.isError || !batch) {
    return (
      <div className="p-4 sm:p-6">
        <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive-soft p-4 text-sm text-destructive">
          Unable to load batch for Print Center.
        </div>
      </div>
    );
  }

  const statusMeta = BATCH_STATUS_META[batch.status];
  const canControlledPrint = batch.status === 3 || batch.status === 4;
  const firstContainer = batch.containers.find((c) => !c.isScrapped) ?? batch.containers[0];

  return (
    <div className="mx-auto max-w-6xl space-y-6 overflow-x-hidden p-4 sm:p-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Link
              to="/batches"
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-muted-foreground hover:bg-surface-subtle hover:text-foreground"
            >
              <ArrowLeft className="size-4" />
              Batches
            </Link>
            <Badge variant={statusMeta.badgeVariant}>{statusMeta.label}</Badge>
          </div>
          <h1 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">
            Controlled Print Center — <span className="font-mono text-primary">{batch.batchNo}</span>
          </h1>
          <p className="text-sm text-muted-foreground">
            {batch.productName} ({batch.productCode}) • Ed25519 Signed QR Labels (Format No: F/QA/058/02-02)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canControlledPrint && (
            <Button asChild variant="outline" className="min-h-11">
              <Link to="/batches/$batchId/scan" params={{ batchId: String(batch.id) }}>
                <ScanLine className="size-4" />
                Open QR Scanner
              </Link>
            </Button>
          )}
        </div>
      </div>

      {/* Print Controls + Live Regulatory Label Preview */}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <Card className="min-w-0 overflow-hidden">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Printer className="size-4 text-primary" />
              Audited Print Actions
            </CardTitle>
            <CardDescription>
              First print logs as CONTROLLED COPY. Every subsequent print requires a 21 CFR Part 11 electronic signature &amp; reason.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {batch.status === 2 && (
              <div className="rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
                Batch is in <strong>For QA Review</strong>. Only <strong>SPECIMEN</strong> copies are allowed until QA approves.
              </div>
            )}

            {canControlledPrint && (
              <label className="flex min-h-11 cursor-pointer items-center justify-between rounded-lg border border-border bg-surface-subtle/60 px-3.5 py-2 text-sm">
                <span className="font-medium text-foreground">Print as SPECIMEN Copy</span>
                <input
                  type="checkbox"
                  checked={specimenMode}
                  onChange={(e) => setSpecimenMode(e.target.checked)}
                  className="size-4 accent-primary"
                />
              </label>
            )}

            <div className="grid gap-2.5">
              <Button
                className="h-auto min-h-11 w-full flex-wrap justify-between gap-2 whitespace-normal py-2.5 text-left"
                disabled={!canPrintLabel || printMutation.isPending || batch.status === 1 || batch.status === 5}
                onClick={() => void triggerPrint('LABEL_PDF')}
              >
                <span className="inline-flex min-w-0 items-center gap-2">
                  <FileDown className="size-4 shrink-0" />
                  {!effectiveSpecimen && priorCountByType.LABEL_PDF >= 1
                    ? `Reprint Label PDF (Copy #${priorCountByType.LABEL_PDF + 1})`
                    : 'Generate Label PDF (F/QA/058/02-02)'}
                </span>
                <Badge variant="outline" className="shrink-0 bg-background/90 text-foreground">
                  {priorCountByType.LABEL_PDF} prior
                </Badge>
              </Button>

              <Button
                variant="outline"
                className="h-auto min-h-11 w-full flex-wrap justify-between gap-2 whitespace-normal py-2.5 text-left"
                disabled={!canPrintLabel || printMutation.isPending || batch.status === 1 || batch.status === 5}
                onClick={() => void triggerPrint('LABEL_ZPL')}
              >
                <span className="inline-flex min-w-0 items-center gap-2">
                  <QrCode className="size-4 shrink-0" />
                  {!effectiveSpecimen && priorCountByType.LABEL_ZPL >= 1
                    ? `Reprint Zebra ZPL (Copy #${priorCountByType.LABEL_ZPL + 1})`
                    : 'Download Zebra ZPL (.zpl)'}
                </span>
                <Badge variant="secondary" className="shrink-0">{priorCountByType.LABEL_ZPL} prior</Badge>
              </Button>

              <Button
                variant="outline"
                className="h-auto min-h-11 w-full flex-wrap justify-between gap-2 whitespace-normal py-2.5 text-left"
                disabled={!canPrintPacking || printMutation.isPending || batch.status === 1 || batch.status === 5}
                onClick={() => void triggerPrint('PACKING_SLIP')}
              >
                <span className="inline-flex min-w-0 items-center gap-2">
                  <FileText className="size-4 shrink-0" />
                  {!effectiveSpecimen && priorCountByType.PACKING_SLIP >= 1
                    ? `Reprint Packing Slip PDF (Copy #${priorCountByType.PACKING_SLIP + 1})`
                    : 'Generate Packing Slip PDF'}
                </span>
                <Badge variant="secondary" className="shrink-0">{priorCountByType.PACKING_SLIP} prior</Badge>
              </Button>
            </div>

            {(!canPrintLabel || !canPrintPacking) && (
              <p className="text-xs text-muted-foreground">
                Note: Your account permissions — Label Print: <strong>{canPrintLabel ? 'Allowed' : 'Restricted'}</strong>, Packing Slip:{' '}
                <strong>{canPrintPacking ? 'Allowed' : 'Restricted'}</strong>.
              </p>
            )}
          </CardContent>
        </Card>

        {/* Live Regulatory Label Preview Card */}
        <Card className="relative min-w-0 overflow-hidden border-2 border-primary/20 bg-white">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden select-none"
          >
            <span className="-rotate-25 text-3xl font-black tracking-widest text-primary/12 sm:text-4xl">
              {liveWatermark}
            </span>
          </div>

          <CardHeader className="relative border-b border-primary/30 pb-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="text-sm font-bold text-foreground">M/s Sarv Biolabs Private Limited</p>
                <p className="font-mono text-xs text-muted-foreground">Drug Lic: S-MNB/08/07 • Kala Amb, HP</p>
              </div>
              <div className="text-right">
                <p className="font-mono text-xs font-semibold text-primary">Format No: F/QA/058/02-02</p>
                <Badge variant={effectiveSpecimen ? 'warning' : labelCopyCount >= 1 ? 'destructive' : 'cyan'}>
                  {liveWatermark}
                </Badge>
              </div>
            </div>
          </CardHeader>

          <CardContent className="relative grid gap-3 pt-4 text-xs sm:grid-cols-2">
            <div>
              <span className="text-muted-foreground">API / Product</span>
              <p className="font-semibold text-foreground">{batch.productName}</p>
            </div>
            <div>
              <span className="text-muted-foreground">Batch No</span>
              <p className="font-mono font-semibold text-foreground">{batch.batchNo}</p>
            </div>
            <div>
              <span className="text-muted-foreground">Mfg / Exp Date</span>
              <p className="font-mono text-foreground">
                {formatDate(batch.mfgDate)} / {formatDate(batch.expiryDate ?? batch.retestDate)}
              </p>
            </div>
            <div>
              <span className="text-muted-foreground">Sample Container / SSCC</span>
              <p className="font-mono text-foreground">
                {firstContainer ? `${firstContainer.containerNo} • ${firstContainer.sscc}` : '—'}
              </p>
            </div>
            <div>
              <span className="text-muted-foreground">Weights</span>
              <p className="font-mono text-foreground">
                {firstContainer
                  ? `Gross ${firstContainer.grossWeight} | Net ${firstContainer.netWeight} ${firstContainer.uomCode ?? ''}`
                  : '—'}
              </p>
            </div>
            <div>
              <span className="text-muted-foreground">Cryptographic Standard</span>
              <p className="inline-flex items-center gap-1 font-mono text-emerald-700">
                <ShieldCheck className="size-3.5" /> Ed25519 VER=2 Signed
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Container Signed QR Payloads & Public Certificate Links */}
      <Card className="min-w-0 overflow-hidden">
        <CardHeader>
          <CardTitle className="text-base">Signed Container QR Payloads (Ed25519 v2)</CardTitle>
          <CardDescription>
            Copy a signed payload to test in the QR Scanner, or open the public regulator authenticity certificate.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {qrPayloads.length === 0 ? (
            <p className="text-sm text-muted-foreground">No active containers found for this batch.</p>
          ) : (
            <div className="space-y-2.5">
              {qrPayloads.map((item) => (
                <div
                  key={item.containerId}
                  className="flex flex-col gap-2 rounded-lg border border-border bg-surface-subtle/40 p-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-foreground">{item.containerNo}</span>
                      <span className="font-mono text-xs text-primary">{item.sscc}</span>
                      <Badge variant="outline" className="font-mono text-[11px]">
                        {item.qrKeyId}
                      </Badge>
                    </div>
                    <p className="truncate font-mono text-[11px] text-muted-foreground" title={item.qrPayload}>
                      {item.qrPayload}
                    </p>
                  </div>

                  <div className="flex shrink-0 flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      className="min-h-10"
                      onClick={() => void copyPayload(item.containerId, item.qrPayload)}
                    >
                      {copiedId === item.containerId ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                      Copy QR
                    </Button>
                    <Button asChild size="sm" variant="secondary" className="min-h-10">
                      <Link
                        to="/verify/$sscc"
                        params={{ sscc: item.sscc }}
                        search={{ s: item.qrSignatureB64url }}
                      >
                        <ExternalLink className="size-3.5" />
                        Public Cert
                      </Link>
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Immutable Print Events Audit Table */}
      <Card className="min-w-0 overflow-hidden">
        <CardHeader>
          <CardTitle className="text-base">Immutable Print Audit Log</CardTitle>
          <CardDescription>Every label PDF, ZPL export, and packing slip print is permanently logged.</CardDescription>
        </CardHeader>
        <CardContent>
          {events.length === 0 ? (
            <p className="text-sm text-muted-foreground">No print events recorded for this batch yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-border text-xs uppercase text-muted-foreground">
                  <tr>
                    <th className="py-2 pr-3">Copy</th>
                    <th className="py-2 pr-3">Type</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2 pr-3">Printed By</th>
                    <th className="py-2 pr-3">Reason</th>
                    <th className="py-2">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {events.map((ev) => (
                    <tr key={ev.id}>
                      <td className="py-2.5 pr-3 font-mono font-semibold">#{ev.copyNumber}</td>
                      <td className="py-2.5 pr-3 font-mono text-xs">{ev.printType}</td>
                      <td className="py-2.5 pr-3">
                        <Badge variant={ev.isReprint ? 'warning' : 'cyan'}>
                          {ev.isReprint ? 'REPRINT (Signed)' : 'CONTROLLED'}
                        </Badge>
                      </td>
                      <td className="py-2.5 pr-3">{ev.printedByName}</td>
                      <td className="py-2.5 pr-3 text-xs text-muted-foreground">{ev.reprintReason ?? '—'}</td>
                      <td className="py-2.5 font-mono text-xs text-muted-foreground">{formatDateTime(ev.printedAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {reprintPendingType && (
        <ESignatureModal
          open={true}
          onOpenChange={(open) => {
            if (!open) setReprintPendingType(null);
          }}
          actionType="reprint"
          batchNo={batch.batchNo}
          productName={batch.productName}
          isSubmitting={printMutation.isPending}
          onConfirm={handleReprintConfirm}
        />
      )}
    </div>
  );
}
