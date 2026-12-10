import { useEffect, useMemo, useRef, useState } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import {
  AlertCircle,
  Download,
  FileDiff,
  Gauge,
  Loader2,
  Lock,
  ScrollText,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import type { AuditEventSummary } from '../../lib/types';
import { formatDateTime } from '../../lib/utils';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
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
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { AuditDiffDrawer } from './AuditDiffDrawer';
import {
  buildAuditCsvUrl,
  useAuditEventsInfinite,
  useAuditFilterOptions,
  type AuditFilters,
} from './auditQueries';

const ALL_VALUE = '__all__';

function actionBadgeVariant(
  action: string,
): 'success' | 'warning' | 'destructive' | 'cyan' | 'secondary' {
  const upper = action.toUpperCase();
  if (upper.includes('SCRAP') || upper.includes('DELETE') || upper.includes('LOCK') || upper.includes('FAIL')) {
    return 'destructive';
  }
  if (upper.includes('APPROVE') || upper.includes('VERIFY') || upper.includes('CREATE')) {
    return 'success';
  }
  if (upper.includes('PRINT') || upper.includes('REPRINT') || upper.includes('SIGN')) {
    return 'cyan';
  }
  if (upper.includes('UPDATE') || upper.includes('SUBMIT') || upper.includes('UNLOCK')) {
    return 'warning';
  }
  return 'secondary';
}

export function AuditExplorerPage() {
  const [rawSearch, setRawSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [entityType, setEntityType] = useState('');
  const [action, setAction] = useState('');
  const [actorEmail, setActorEmail] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [selectedEventId, setSelectedEventId] = useState<number | null>(null);
  const [isExporting, setIsExporting] = useState(false);

  const scrollContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(rawSearch.trim());
    }, 250);
    return () => window.clearTimeout(timer);
  }, [rawSearch]);

  const filters: AuditFilters = useMemo(
    () => ({
      q: debouncedSearch || undefined,
      entityType: entityType || undefined,
      action: action || undefined,
      actorEmail: actorEmail.trim() || undefined,
      from: fromDate || undefined,
      to: toDate || undefined,
      limit: 50,
    }),
    [debouncedSearch, entityType, action, actorEmail, fromDate, toDate],
  );

  const filterOptionsQuery = useAuditFilterOptions();
  const auditQuery = useAuditEventsInfinite(filters);

  const allEvents = useMemo<AuditEventSummary[]>(
    () => auditQuery.data?.pages.flatMap((page) => page.items) ?? [],
    [auditQuery.data],
  );

  const latestPage = auditQuery.data?.pages[auditQuery.data.pages.length - 1];
  const totalCount = latestPage?.totalCount ?? allEvents.length;
  const lastLatencyMs =
    latestPage?.queryTimeMs ?? latestPage?.clientLatencyMs ?? null;

  const hasActiveFilters = Boolean(
    rawSearch.trim() || entityType || action || actorEmail.trim() || fromDate || toDate,
  );

  function clearFilters() {
    setRawSearch('');
    setDebouncedSearch('');
    setEntityType('');
    setAction('');
    setActorEmail('');
    setFromDate('');
    setToDate('');
  }

  async function handleExportCsv() {
    setIsExporting(true);
    try {
      const url = buildAuditCsvUrl(filters);
      const response = await fetch(url, {
        method: 'GET',
        credentials: 'include',
        headers: { Accept: 'text/csv' },
      });
      if (!response.ok) {
        throw new Error(`Export failed (HTTP ${response.status})`);
      }
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = `esycod-audit-trail-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 4000);
      toast.success('Audit trail exported as CSV');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to export audit log.');
    } finally {
      setIsExporting(false);
    }
  }

  const rowVirtualizer = useVirtualizer({
    count: allEvents.length,
    getScrollElement: () => scrollContainerRef.current,
    estimateSize: () => 84,
    overscan: 8,
  });

  const virtualItems = rowVirtualizer.getVirtualItems();

  useEffect(() => {
    const lastItem = virtualItems[virtualItems.length - 1];
    if (!lastItem) return;
    if (
      lastItem.index >= allEvents.length - 5 &&
      auditQuery.hasNextPage &&
      !auditQuery.isFetchingNextPage
    ) {
      void auditQuery.fetchNextPage();
    }
  }, [
    virtualItems,
    allEvents.length,
    auditQuery.hasNextPage,
    auditQuery.isFetchingNextPage,
    auditQuery.fetchNextPage,
  ]);

  return (
    <div className="space-y-5 overflow-x-hidden">
      {/* Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="cyan">Compliance</Badge>
            <Badge variant="success" className="gap-1">
              <Lock className="size-3" aria-hidden="true" />
              21 CFR Part 11 Tamper-Evident
            </Badge>
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-foreground">
            Audit Trail
          </h1>
          <p className="text-sm text-muted-foreground">
            Review permanent records of every batch, product, user, and print action with field-level
            change history.
          </p>
        </div>

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              onClick={() => void handleExportCsv()}
              disabled={isExporting}
              className="min-h-10 shrink-0"
            >
              {isExporting ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <Download className="size-4" aria-hidden="true" />
              )}
              {isExporting ? 'Exporting CSV…' : 'Export CSV'}
            </Button>
          </TooltipTrigger>
          <TooltipContent>Download filtered audit entries as a CSV report</TooltipContent>
        </Tooltip>
      </div>

      {/* Filter Toolbar */}
      <Card className="min-w-0 overflow-hidden">
        <CardContent className="space-y-3 pt-4">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-12">
            <div className="relative lg:col-span-4">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                type="search"
                value={rawSearch}
                onChange={(e) => setRawSearch(e.target.value)}
                placeholder="Search record ID, user, action, or changes…"
                aria-label="Search audit events"
                className="pl-10"
              />
            </div>

            <div className="lg:col-span-2">
              <Select
                value={entityType || ALL_VALUE}
                onValueChange={(val) => setEntityType(val === ALL_VALUE ? '' : val)}
              >
                <SelectTrigger className="w-full" aria-label="Filter by record type">
                  <SelectValue placeholder="All Records" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL_VALUE}>All Records</SelectItem>
                  {(filterOptionsQuery.data?.entityTypes ?? []).map((et) => (
                    <SelectItem key={et} value={et}>
                      {et}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="lg:col-span-2">
              <Select
                value={action || ALL_VALUE}
                onValueChange={(val) => setAction(val === ALL_VALUE ? '' : val)}
              >
                <SelectTrigger className="w-full" aria-label="Filter by action">
                  <SelectValue placeholder="All Actions" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL_VALUE}>All Actions</SelectItem>
                  {(filterOptionsQuery.data?.actions ?? []).map((act) => (
                    <SelectItem key={act} value={act}>
                      {act}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="lg:col-span-2">
              <Input
                type="text"
                list="audit-actor-options"
                value={actorEmail}
                onChange={(e) => setActorEmail(e.target.value)}
                placeholder="User email…"
                aria-label="Filter by user email"
              />
              <datalist id="audit-actor-options">
                {(filterOptionsQuery.data?.actors ?? []).map((actor) => (
                  <option key={actor.email} value={actor.email}>
                    {actor.name}
                  </option>
                ))}
              </datalist>
            </div>

            <div className="grid grid-cols-2 gap-2 lg:col-span-2">
              <Input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                aria-label="From date"
                className="min-w-0 px-2 text-xs"
              />
              <Input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                aria-label="To date"
                className="min-w-0 px-2 text-xs"
              />
            </div>
          </div>

          {/* Status Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-xs">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
              <span className="font-mono-tabular font-semibold text-foreground">
                {totalCount.toLocaleString()} matching
              </span>
              <span className="font-mono-tabular text-muted-foreground">
                {allEvents.length.toLocaleString()} loaded
              </span>
              {lastLatencyMs !== null && (
                <span className="inline-flex items-center gap-1 font-mono-tabular text-primary">
                  <Gauge className="size-3.5" aria-hidden="true" />
                  {lastLatencyMs} ms
                </span>
              )}
              <span className="inline-flex items-center gap-1 text-success">
                <ShieldCheck className="size-3.5" aria-hidden="true" />
                Permanent Write-Only Log
              </span>
            </div>

            {hasActiveFilters && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={clearFilters}
                className="h-8 gap-1 text-xs"
              >
                <X className="size-3.5" />
                Clear filters
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {auditQuery.isError && (
        <Alert variant="destructive">
          <AlertCircle className="size-4" />
          <AlertTitle>Couldn&apos;t load audit records</AlertTitle>
          <AlertDescription>
            Confirm you have Admin or Manager access and refresh the page.
          </AlertDescription>
        </Alert>
      )}

      {/* Virtualized Responsive Audit Ledger */}
      <div className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="hidden grid-cols-12 gap-3 border-b border-border bg-surface px-4 py-2.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground sm:grid">
          <div className="col-span-2">Timestamp</div>
          <div className="col-span-2">Action</div>
          <div className="col-span-3">Record</div>
          <div className="col-span-3">User</div>
          <div className="col-span-2 text-right">Details / IP</div>
        </div>

        {auditQuery.isLoading ? (
          <div className="space-y-2.5 p-4">
            {[1, 2, 3, 4, 5].map((n) => (
              <Skeleton key={n} className="h-16 w-full rounded-lg" />
            ))}
          </div>
        ) : allEvents.length === 0 ? (
          <Empty className="border-0 py-14">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <ScrollText className="size-5" aria-hidden="true" />
              </EmptyMedia>
              <EmptyTitle>No matching audit events</EmptyTitle>
              <EmptyDescription>
                Try widening your date range or clearing the active filters.
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <div
            ref={scrollContainerRef}
            data-testid="audit-virtual-list"
            className="h-[min(62dvh,620px)] overflow-y-auto"
          >
            <div
              className="relative w-full"
              style={{ height: `${rowVirtualizer.getTotalSize()}px` }}
            >
              {virtualItems.map((virtualRow) => {
                const event = allEvents[virtualRow.index];
                if (!event) return null;
                return (
                  <div
                    key={event.id}
                    data-index={virtualRow.index}
                    ref={rowVirtualizer.measureElement}
                    style={{
                      position: 'absolute',
                      top: 0,
                      left: 0,
                      width: '100%',
                      transform: `translateY(${virtualRow.start}px)`,
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedEventId(event.id)}
                      className="w-full border-b border-border px-4 py-3 text-left transition-colors hover:bg-sarv-cyan-soft/40 focus-visible:bg-sarv-cyan-soft/50 focus-visible:outline-none"
                    >
                      {/* Desktop Row (>= 640px) */}
                      <div className="hidden grid-cols-12 items-center gap-3 sm:grid">
                        <div className="col-span-2 min-w-0">
                          <p className="font-mono-tabular truncate text-xs font-semibold text-foreground">
                            {formatDateTime(event.occurredAt)}
                          </p>
                          <p className="font-mono-tabular text-[10px] text-muted-foreground">
                            #{event.id}
                          </p>
                        </div>

                        <div className="col-span-2 min-w-0">
                          <Badge
                            variant={actionBadgeVariant(event.action)}
                            className="max-w-full truncate font-mono-tabular text-[10px]"
                          >
                            {event.action}
                          </Badge>
                        </div>

                        <div className="col-span-3 min-w-0">
                          <p className="truncate text-xs font-bold text-foreground">
                            {event.entityType}
                          </p>
                          <p className="font-mono-tabular truncate text-[11px] text-primary">
                            ID: {event.entityId}
                          </p>
                        </div>

                        <div className="col-span-3 min-w-0">
                          <p className="truncate text-xs font-semibold text-foreground">
                            {event.actorName}
                          </p>
                          <p className="font-mono-tabular truncate text-[11px] text-muted-foreground">
                            {event.actorEmail}
                          </p>
                        </div>

                        <div className="col-span-2 flex flex-col items-end justify-center gap-0.5">
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-primary">
                            <FileDiff className="size-3.5" aria-hidden="true" />
                            Inspect
                          </span>
                          <span className="font-mono-tabular text-[10px] text-muted-foreground">
                            {event.ipAddress ?? '—'}
                          </span>
                        </div>
                      </div>

                      {/* Mobile Card (< 640px) */}
                      <div className="space-y-1.5 sm:hidden">
                        <div className="flex items-center justify-between gap-2">
                          <Badge
                            variant={actionBadgeVariant(event.action)}
                            className="max-w-[65%] truncate font-mono-tabular text-[10px]"
                          >
                            {event.action}
                          </Badge>
                          <span className="font-mono-tabular shrink-0 text-[10px] text-muted-foreground">
                            #{event.id}
                          </span>
                        </div>
                        <div className="flex items-baseline justify-between gap-2">
                          <p className="truncate text-xs font-bold text-foreground">
                            {event.entityType}{' '}
                            <span className="font-mono-tabular font-semibold text-primary">
                              #{event.entityId}
                            </span>
                          </p>
                          <span className="font-mono-tabular shrink-0 text-[10px] text-muted-foreground">
                            {formatDateTime(event.occurredAt)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                          <span className="truncate">
                            {event.actorName} ({event.actorEmail})
                          </span>
                          <span className="inline-flex shrink-0 items-center gap-1 font-semibold text-primary">
                            <FileDiff className="size-3" aria-hidden="true" />
                            Inspect
                          </span>
                        </div>
                      </div>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Infinite Scroll Footer */}
        {allEvents.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-surface px-4 py-2.5 text-xs">
            <span className="font-mono-tabular text-muted-foreground">
              Showing {allEvents.length.toLocaleString()} of {totalCount.toLocaleString()} events
            </span>
            {auditQuery.hasNextPage ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="min-h-9"
                disabled={auditQuery.isFetchingNextPage}
                onClick={() => void auditQuery.fetchNextPage()}
              >
                {auditQuery.isFetchingNextPage ? (
                  <>
                    <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                    Loading more…
                  </>
                ) : (
                  'Load more events'
                )}
              </Button>
            ) : (
              <span className="font-mono-tabular text-[11px] text-muted-foreground">
                End of log
              </span>
            )}
          </div>
        )}
      </div>

      <AuditDiffDrawer
        eventId={selectedEventId}
        onOpenChange={(open) => {
          if (!open) setSelectedEventId(null);
        }}
      />
    </div>
  );
}
