import { useMemo } from 'react';
import {
  AlertCircle,
  ChevronRight,
  FileSignature,
  Globe,
  Hash,
  Lock,
  ShieldCheck,
  User,
} from 'lucide-react';
import type { AuditDiffEntry, AuditEventDetail } from '../../lib/types';
import { formatDateTime } from '../../lib/utils';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuditEventDetail } from './auditQueries';

export interface AuditDiffDrawerProps {
  eventId: number | null;
  onOpenChange: (open: boolean) => void;
}

function formatDiffValue(value: unknown): string {
  if (value === null || value === undefined) return '—';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

function deriveDiffs(detail: AuditEventDetail): AuditDiffEntry[] {
  if (detail.diffs && detail.diffs.length > 0) {
    return detail.diffs;
  }
  const before = detail.beforeState ?? {};
  const after = detail.afterState ?? {};
  const keys = Array.from(new Set([...Object.keys(before), ...Object.keys(after)])).sort();
  return keys.map((field) => {
    const hasBefore = Object.prototype.hasOwnProperty.call(before, field);
    const hasAfter = Object.prototype.hasOwnProperty.call(after, field);
    const beforeVal = hasBefore ? before[field] : undefined;
    const afterVal = hasAfter ? after[field] : undefined;

    if (!hasBefore && hasAfter) {
      return { field, changeType: 'ADDED', beforeValue: null, afterValue: afterVal };
    }
    if (hasBefore && !hasAfter) {
      return { field, changeType: 'REMOVED', beforeValue: beforeVal, afterValue: null };
    }
    if (JSON.stringify(beforeVal) !== JSON.stringify(afterVal)) {
      return {
        field,
        changeType: 'MODIFIED',
        beforeValue: beforeVal,
        afterValue: afterVal,
      };
    }
    return {
      field,
      changeType: 'UNCHANGED',
      beforeValue: beforeVal,
      afterValue: afterVal,
    };
  });
}

function changeBadgeVariant(
  changeType: AuditDiffEntry['changeType'],
): 'success' | 'warning' | 'destructive' | 'secondary' {
  switch (changeType) {
    case 'ADDED':
      return 'success';
    case 'MODIFIED':
      return 'warning';
    case 'REMOVED':
      return 'destructive';
    default:
      return 'secondary';
  }
}

function rowHighlightClass(changeType: AuditDiffEntry['changeType']): string {
  switch (changeType) {
    case 'ADDED':
      return 'bg-success-soft/45';
    case 'MODIFIED':
      return 'bg-warning-soft/45';
    case 'REMOVED':
      return 'bg-destructive-soft/45';
    default:
      return 'bg-background';
  }
}

export function AuditDiffDrawer({ eventId, onOpenChange }: AuditDiffDrawerProps) {
  const detailQuery = useAuditEventDetail(eventId);
  const detail = detailQuery.data;

  const diffs = useMemo(() => (detail ? deriveDiffs(detail) : []), [detail]);
  const changedCount = useMemo(
    () => diffs.filter((d) => d.changeType !== 'UNCHANGED').length,
    [diffs],
  );

  return (
    <Sheet open={eventId !== null} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="w-[min(96vw,44rem)] overflow-y-auto p-0"
      >
        <SheetHeader className="border-b border-border bg-surface px-5 py-4">
          <div className="flex flex-wrap items-center gap-2 pr-8">
            <Badge variant="cyan" className="font-mono-tabular">
              Event #{eventId ?? '—'}
            </Badge>
            {detail && (
              <Badge variant="outline" className="font-mono-tabular">
                {detail.action}
              </Badge>
            )}
            <Badge variant="success" className="gap-1">
              <Lock className="size-3" aria-hidden="true" />
              Permanent Record
            </Badge>
          </div>
          <SheetTitle className="mt-1 text-base font-extrabold tracking-tight">
            {detail
              ? `${detail.entityType} · ${detail.entityId}`
              : 'Audit Event Details'}
          </SheetTitle>
          <SheetDescription>
            Field-level change history and linked 21 CFR Part 11 electronic signatures.
          </SheetDescription>
        </SheetHeader>

        <div className="space-y-5 p-5">
          {detailQuery.isLoading && (
            <div className="space-y-3">
              <Skeleton className="h-24 w-full rounded-xl" />
              <Skeleton className="h-44 w-full rounded-xl" />
            </div>
          )}

          {detailQuery.isError && (
            <Alert variant="destructive">
              <AlertCircle className="size-4" />
              <AlertTitle>Couldn&apos;t load event details</AlertTitle>
              <AlertDescription>
                Check your permissions and try selecting this event again.
              </AlertDescription>
            </Alert>
          )}

          {detail && (
            <>
              {/* Metadata Grid */}
              <section aria-label="Audit event metadata">
                <dl className="grid grid-cols-1 gap-3 rounded-xl border border-border bg-surface p-3.5 text-xs sm:grid-cols-2">
                  <div className="min-w-0">
                    <dt className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                      <User className="size-3" aria-hidden="true" />
                      User
                    </dt>
                    <dd className="mt-0.5 truncate font-bold text-foreground">
                      {detail.actorName}
                    </dd>
                    <dd className="truncate font-mono-tabular text-[11px] text-muted-foreground">
                      {detail.actorEmail}
                    </dd>
                  </div>

                  <div className="min-w-0">
                    <dt className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                      Timestamp
                    </dt>
                    <dd className="mt-0.5 font-mono-tabular font-semibold text-foreground">
                      {formatDateTime(detail.occurredAt)}
                    </dd>
                  </div>

                  <div className="min-w-0">
                    <dt className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                      <Globe className="size-3" aria-hidden="true" />
                      IP Address
                    </dt>
                    <dd className="mt-0.5 font-mono-tabular font-medium text-foreground">
                      {detail.ipAddress ?? '—'}
                    </dd>
                  </div>

                  <div className="min-w-0">
                    <dt className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                      <Hash className="size-3" aria-hidden="true" />
                      Trace ID
                    </dt>
                    <dd className="mt-0.5 break-all font-mono-tabular text-[11px] text-primary">
                      {detail.requestId ?? '—'}
                    </dd>
                  </div>
                </dl>
              </section>

              {/* Field-Level Changes */}
              <section aria-label="Field-level changes" className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-foreground">Field Changes</h3>
                  <span className="font-mono-tabular text-xs text-muted-foreground">
                    {changedCount} changed / {diffs.length} field(s)
                  </span>
                </div>

                {diffs.length === 0 ? (
                  <div className="rounded-xl border border-border bg-surface p-4 text-center text-xs text-muted-foreground">
                    No before/after field values were recorded for this event.
                  </div>
                ) : (
                  <div className="overflow-hidden rounded-xl border border-border">
                    <div className="hidden grid-cols-12 border-b border-border bg-surface px-3 py-2 text-[10px] font-bold uppercase tracking-wider text-muted-foreground sm:grid">
                      <span className="col-span-3">Field</span>
                      <span className="col-span-2">Change</span>
                      <span className="col-span-3">Before</span>
                      <span className="col-span-4">After</span>
                    </div>
                    <div className="divide-y divide-border">
                      {diffs.map((entry) => (
                        <div
                          key={entry.field}
                          className={`grid grid-cols-1 gap-1.5 px-3 py-2.5 text-xs sm:grid-cols-12 sm:items-start sm:gap-2 ${rowHighlightClass(
                            entry.changeType,
                          )}`}
                        >
                          <div className="break-all font-mono-tabular font-bold text-foreground sm:col-span-3">
                            {entry.field}
                          </div>
                          <div className="sm:col-span-2">
                            <Badge
                              variant={changeBadgeVariant(entry.changeType)}
                              className="px-1.5 py-0 text-[10px]"
                            >
                              {entry.changeType}
                            </Badge>
                          </div>
                          <div className="min-w-0 sm:col-span-3">
                            <span className="text-[10px] font-semibold uppercase text-muted-foreground sm:hidden">
                              Before:{' '}
                            </span>
                            <span className="break-all font-mono-tabular text-[11px] text-muted-foreground">
                              {formatDiffValue(entry.beforeValue)}
                            </span>
                          </div>
                          <div className="min-w-0 sm:col-span-4">
                            <span className="text-[10px] font-semibold uppercase text-muted-foreground sm:hidden">
                              After:{' '}
                            </span>
                            <span className="break-all font-mono-tabular text-[11px] font-semibold text-foreground">
                              {formatDiffValue(entry.afterValue)}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </section>

              {/* Collapsible Raw Snapshots */}
              <section aria-label="Raw record snapshots" className="space-y-2">
                <details className="group rounded-xl border border-border bg-surface/60">
                  <summary className="flex cursor-pointer list-none items-center gap-2 px-3.5 py-2.5 text-xs font-bold text-foreground">
                    <ChevronRight className="size-3.5 transition-transform group-open:rotate-90" />
                    Before Snapshot (Raw)
                  </summary>
                  <pre className="max-h-56 overflow-auto border-t border-border bg-background p-3 font-mono-tabular text-[11px] text-foreground">
                    {detail.beforeState
                      ? JSON.stringify(detail.beforeState, null, 2)
                      : 'null'}
                  </pre>
                </details>

                <details className="group rounded-xl border border-border bg-surface/60">
                  <summary className="flex cursor-pointer list-none items-center gap-2 px-3.5 py-2.5 text-xs font-bold text-foreground">
                    <ChevronRight className="size-3.5 transition-transform group-open:rotate-90" />
                    After Snapshot (Raw)
                  </summary>
                  <pre className="max-h-56 overflow-auto border-t border-border bg-background p-3 font-mono-tabular text-[11px] text-foreground">
                    {detail.afterState
                      ? JSON.stringify(detail.afterState, null, 2)
                      : 'null'}
                  </pre>
                </details>
              </section>

              <Separator />

              {/* Linked 21 CFR Part 11 Electronic Signatures */}
              <section aria-label="Linked electronic signatures" className="space-y-2.5">
                <div className="flex items-center gap-2">
                  <FileSignature className="size-4 text-primary" aria-hidden="true" />
                  <h3 className="text-sm font-bold text-foreground">
                    Linked Signatures ({detail.linkedSignatures?.length ?? 0})
                  </h3>
                </div>

                {!detail.linkedSignatures || detail.linkedSignatures.length === 0 ? (
                  <p className="rounded-xl border border-border bg-surface px-3.5 py-3 text-xs text-muted-foreground">
                    No electronic signatures are linked directly to this record.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {detail.linkedSignatures.map((sig) => (
                      <div
                        key={sig.id}
                        className="space-y-1.5 rounded-xl border border-border bg-surface/70 p-3 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <Badge variant="success" className="gap-1">
                            <ShieldCheck className="size-3" aria-hidden="true" />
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
                        <p className="text-foreground/90">{sig.meaning}</p>
                        {sig.reason && (
                          <p className="rounded-md border border-border bg-background px-2.5 py-1 text-[11px] text-muted-foreground">
                            <strong className="text-foreground">Reason:</strong> {sig.reason}
                          </p>
                        )}
                        <p className="break-all rounded-md bg-background px-2.5 py-1 font-mono-tabular text-[10px] text-primary">
                          SHA-256: {sig.recordSha256}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
