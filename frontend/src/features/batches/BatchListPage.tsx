import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearch } from '@tanstack/react-router';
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
  Eye,
  FlaskConical,
  Pencil,
  Plus,
  Printer,
  ScanLine,
  Search,
  X,
} from 'lucide-react';
import {
  BATCH_STATUS_META,
  type BatchFilterParams,
  type BatchStatusCode,
  type BatchSummary,
} from '../../lib/types';
import { cn, formatDate } from '../../lib/utils';
import { useProducts } from '../master-data/masterDataQueries';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Card, CardContent } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import { Select } from '../../components/ui/select';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '../../components/ui/sheet';
import { useBatches } from './batchQueries';
import { BatchQaPanel } from './BatchQaPanel';

export interface BatchListSearchParams {
  status?: BatchStatusCode;
  productId?: number;
  q?: string;
}

const columnHelper = createColumnHelper<BatchSummary>();

function useIsDualPaneViewport(): boolean {
  const [matches, setMatches] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return window.matchMedia('(min-width: 900px)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mql = window.matchMedia('(min-width: 900px)');
    const onChange = (event: MediaQueryListEvent) => setMatches(event.matches);
    setMatches(mql.matches);
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, []);

  return matches;
}

export function BatchListPage() {
  const navigate = useNavigate();
  const searchParams = useSearch({ strict: false }) as BatchListSearchParams;
  const isDualPane = useIsDualPaneViewport();

  const [rawSearch, setRawSearch] = useState(searchParams.q ?? '');
  const [sorting, setSorting] = useState<SortingState>([]);
  const [selectedBatchId, setSelectedBatchId] = useState<number | null>(null);

  useEffect(() => {
    setRawSearch(searchParams.q ?? '');
  }, [searchParams.q]);

  // Debounce URL-synced search query `q`
  useEffect(() => {
    const trimmed = rawSearch.trim();
    const currentQ = searchParams.q ?? '';
    if (trimmed === currentQ) return;

    const timer = window.setTimeout(() => {
      void navigate({
        to: '/batches',
        search: {
          status: searchParams.status,
          productId: searchParams.productId,
          q: trimmed || undefined,
        },
        replace: true,
      });
    }, 250);

    return () => window.clearTimeout(timer);
  }, [rawSearch, searchParams.q, searchParams.status, searchParams.productId, navigate]);

  const filters: BatchFilterParams = useMemo(
    () => ({
      status: searchParams.status ?? '',
      productId: searchParams.productId ?? '',
      q: searchParams.q ?? '',
    }),
    [searchParams.status, searchParams.productId, searchParams.q],
  );

  const batchesQuery = useBatches(filters);
  const productsQuery = useProducts('');

  const batches = batchesQuery.data ?? [];

  function updateFilter(patch: Partial<BatchListSearchParams>) {
    void navigate({
      to: '/batches',
      search: {
        status: 'status' in patch ? patch.status : searchParams.status,
        productId: 'productId' in patch ? patch.productId : searchParams.productId,
        q: 'q' in patch ? patch.q : searchParams.q,
      },
      replace: true,
    });
  }

  function clearFilters() {
    setRawSearch('');
    void navigate({
      to: '/batches',
      search: {},
      replace: true,
    });
  }

  const hasActiveFilters = Boolean(
    searchParams.status || searchParams.productId || searchParams.q,
  );

  const columns = useMemo(
    () => [
      columnHelper.accessor('batchNo', {
        header: 'Batch / Product',
        cell: (info) => {
          const row = info.row.original;
          return (
            <div className="min-w-0 space-y-0.5">
              <div className="flex items-center gap-1.5">
                <span className="font-mono-tabular text-sm font-bold text-foreground">
                  {row.batchNo}
                </span>
                {row.isLot && (
                  <Badge variant="outline" className="px-1.5 py-0 text-[10px]">
                    LOT
                  </Badge>
                )}
              </div>
              <p className="truncate text-xs text-muted-foreground">
                <span className="font-mono-tabular font-semibold text-primary">
                  {row.productCode}
                </span>{' '}
                · {row.productName}
              </p>
            </div>
          );
        },
      }),
      columnHelper.accessor('mfgDate', {
        header: 'Mfg / Exp',
        cell: (info) => {
          const row = info.row.original;
          return (
            <div className="space-y-0.5 font-mono-tabular text-xs">
              <p className="font-medium text-foreground">{formatDate(row.mfgDate)}</p>
              <p className="text-muted-foreground">
                {row.expiryDate
                  ? `Exp ${formatDate(row.expiryDate)}`
                  : row.retestDate
                    ? `Ret ${formatDate(row.retestDate)}`
                    : '—'}
              </p>
            </div>
          );
        },
      }),
      columnHelper.accessor('batchSize', {
        header: 'Size / Units',
        cell: (info) => {
          const row = info.row.original;
          const dp = Math.min(4, Math.max(1, row.uomPrecision ?? 3));
          return (
            <div className="space-y-0.5 font-mono-tabular text-xs">
              <p className="font-bold text-foreground">{row.batchSize.toFixed(dp)}</p>
              <p className="text-muted-foreground">
                {row.containerCount} {row.containerCount === 1 ? 'container' : 'containers'}
              </p>
            </div>
          );
        },
      }),
      columnHelper.accessor('status', {
        header: 'Status',
        cell: (info) => {
          const meta = BATCH_STATUS_META[info.getValue()];
          return <Badge variant={meta.badgeVariant}>{meta.shortLabel}</Badge>;
        },
      }),
      columnHelper.display({
        id: 'actions',
        header: () => <span className="sr-only">Actions</span>,
        cell: (info) => {
          const row = info.row.original;
          const isSelected = selectedBatchId === row.id;
          return (
            <div className="flex items-center justify-end gap-1.5">
              <Button
                type="button"
                variant={isSelected ? 'default' : 'subtle'}
                size="sm"
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedBatchId(row.id);
                }}
              >
                <Eye className="size-3.5" />
                Inspect
              </Button>
              {row.status < 3 && (
                <Button
                  asChild
                  variant="outline"
                  size="sm"
                  onClick={(e) => e.stopPropagation()}
                >
                  <Link to="/batches/$batchId/edit" params={{ batchId: String(row.id) }}>
                    <Pencil className="size-3.5" />
                    Edit
                  </Link>
                </Button>
              )}
              {(row.status === 3 || row.status === 4) && (
                <>
                  <Button
                    asChild
                    variant="outline"
                    size="sm"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <Link to="/batches/$batchId/print" params={{ batchId: String(row.id) }}>
                      <Printer className="size-3.5" />
                      Print
                    </Link>
                  </Button>
                  <Button
                    asChild
                    variant="outline"
                    size="sm"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <Link to="/batches/$batchId/scan" params={{ batchId: String(row.id) }}>
                      <ScanLine className="size-3.5" />
                      Scan
                    </Link>
                  </Button>
                </>
              )}
            </div>
          );
        },
      }),
    ],
    [selectedBatchId],
  );

  const table = useReactTable({
    data: batches,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });

  const showDualPane = selectedBatchId !== null;

  return (
    <div className="@container space-y-5">
      {/* Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="cyan">Phase 2 Workflow</Badge>
            <span className="font-mono-tabular text-xs text-muted-foreground">
              21 CFR Part 11 Controlled
            </span>
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-foreground">
            Batch Manufacturing &amp; QA Queue
          </h1>
          <p className="text-sm text-muted-foreground">
            Track batches from production entry through QA weight verification, checklist
            evaluation, and dual-component electronic approval.
          </p>
        </div>

        <Button asChild>
          <Link to="/batches/new">
            <Plus className="size-4" />
            New Batch
          </Link>
        </Button>
      </div>

      {/* URL-Synced Filter Bar */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
        <div className="relative sm:col-span-5">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={rawSearch}
            onChange={(e) => setRawSearch(e.target.value)}
            placeholder="Search batch no., product, customer, or SO…"
            aria-label="Search batches"
            className="pl-10"
          />
        </div>

        <div className="sm:col-span-3">
          <Select
            aria-label="Filter by batch status"
            value={searchParams.status ? String(searchParams.status) : ''}
            onChange={(e) =>
              updateFilter({
                status: e.target.value ? (Number(e.target.value) as BatchStatusCode) : undefined,
              })
            }
          >
            <option value="">All Statuses</option>
            <option value="1">1 — For Production</option>
            <option value="2">2 — For QA Review</option>
            <option value="3">3 — QA Approved</option>
            <option value="4">4 — Verified</option>
            <option value="5">5 — Scrapped</option>
          </Select>
        </div>

        <div className="sm:col-span-3">
          <Select
            aria-label="Filter by product"
            value={searchParams.productId ? String(searchParams.productId) : ''}
            onChange={(e) =>
              updateFilter({
                productId: e.target.value ? Number(e.target.value) : undefined,
              })
            }
          >
            <option value="">All Products</option>
            {(productsQuery.data ?? []).map((p) => (
              <option key={p.id} value={p.id}>
                {p.code} — {p.name}
              </option>
            ))}
          </Select>
        </div>

        <div className="flex items-center justify-between gap-2 sm:col-span-1 sm:justify-end">
          {hasActiveFilters ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={clearFilters}
              aria-label="Clear filters"
            >
              <X className="size-4" />
              Reset
            </Button>
          ) : (
            <span className="font-mono-tabular text-xs text-muted-foreground">
              {batches.length} {batches.length === 1 ? 'batch' : 'batches'}
            </span>
          )}
        </div>
      </div>

      {batchesQuery.isError && (
        <div
          role="alert"
          className="rounded-xl border border-destructive/30 bg-destructive-soft px-4 py-3 text-sm text-destructive"
        >
          Unable to load batches. Verify backend API connectivity and refresh.
        </div>
      )}

      {/* Dual-Pane Master-Detail Layout with 28px Central Hinge Gutter (>= 900px) */}
      <div
        className={cn(
          'w-full',
          showDualPane &&
            'min-[900px]:grid min-[900px]:grid-cols-[minmax(0,1fr)_28px_minmax(0,1.05fr)] min-[900px]:items-start',
        )}
      >
        {/* Left Master Pane */}
        <div className="min-w-0">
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
                        <th key={header.id} className="px-3.5 py-3">
                          {header.isPlaceholder ? null : canSort ? (
                            <button
                              type="button"
                              onClick={header.column.getToggleSortingHandler()}
                              className="inline-flex items-center gap-1 font-semibold uppercase tracking-wider text-muted-foreground hover:text-foreground"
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
                {batchesQuery.isLoading ? (
                  <tr>
                    <td
                      colSpan={columns.length}
                      className="px-4 py-10 text-center text-muted-foreground"
                    >
                      Loading batches…
                    </td>
                  </tr>
                ) : table.getRowModel().rows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={columns.length}
                      className="px-4 py-12 text-center text-muted-foreground"
                    >
                      No batches match the active filters.
                    </td>
                  </tr>
                ) : (
                  table.getRowModel().rows.map((row) => {
                    const isSelected = selectedBatchId === row.original.id;
                    return (
                      <tr
                        key={row.id}
                        onClick={() => setSelectedBatchId(row.original.id)}
                        className={cn(
                          'cursor-pointer transition-colors',
                          isSelected ? 'bg-sarv-cyan-soft/60' : 'hover:bg-surface/70',
                        )}
                      >
                        {row.getVisibleCells().map((cell) => (
                          <td key={cell.id} className="px-3.5 py-3 align-top">
                            {flexRender(cell.column.columnDef.cell, cell.getContext())}
                          </td>
                        ))}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Mobile Stacked Cards (< 640px, iPhone Duo 382px / 385px) */}
          <div className="space-y-3 sm:hidden">
            {batchesQuery.isLoading ? (
              [1, 2, 3].map((n) => (
                <div
                  key={n}
                  className="h-36 animate-pulse rounded-xl border border-border bg-background"
                />
              ))
            ) : batches.length === 0 ? (
              <Card>
                <CardContent className="flex flex-col items-center py-10 text-center">
                  <FlaskConical className="size-7 text-muted-foreground" />
                  <p className="mt-2 text-sm font-bold text-foreground">No batches found</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Create a new production batch or clear your filters.
                  </p>
                </CardContent>
              </Card>
            ) : (
              batches.map((item) => {
                const statusMeta = BATCH_STATUS_META[item.status];
                const dp = Math.min(4, Math.max(1, item.uomPrecision ?? 3));
                return (
                  <Card
                    key={item.id}
                    className={cn(
                      'transition-colors',
                      selectedBatchId === item.id && 'border-primary ring-1 ring-primary/30',
                    )}
                  >
                    <CardContent className="space-y-3 pt-4">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <p className="font-mono-tabular text-sm font-extrabold text-foreground">
                              {item.batchNo}
                            </p>
                            {item.isLot && (
                              <Badge variant="outline" className="px-1.5 py-0 text-[10px]">
                                LOT
                              </Badge>
                            )}
                          </div>
                          <p className="mt-0.5 truncate text-xs text-muted-foreground">
                            <span className="font-mono-tabular font-semibold text-primary">
                              {item.productCode}
                            </span>{' '}
                            · {item.productName}
                          </p>
                        </div>
                        <Badge variant={statusMeta.badgeVariant} className="shrink-0">
                          {statusMeta.shortLabel}
                        </Badge>
                      </div>

                      <dl className="grid grid-cols-2 gap-2 text-xs">
                        <div>
                          <dt className="text-muted-foreground">Batch Size</dt>
                          <dd className="font-mono-tabular font-bold text-foreground">
                            {item.batchSize.toFixed(dp)}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-muted-foreground">Containers</dt>
                          <dd className="font-mono-tabular font-medium text-foreground">
                            {item.containerCount}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-muted-foreground">Mfg Date</dt>
                          <dd className="font-mono-tabular font-medium text-foreground">
                            {formatDate(item.mfgDate)}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-muted-foreground">Exp / Retest</dt>
                          <dd className="font-mono-tabular font-medium text-foreground">
                            {item.expiryDate
                              ? formatDate(item.expiryDate)
                              : formatDate(item.retestDate)}
                          </dd>
                        </div>
                      </dl>

                      <div className="flex flex-wrap gap-2 border-t border-border pt-3">
                        <Button
                          type="button"
                          variant="subtle"
                          className="flex-1"
                          onClick={() => setSelectedBatchId(item.id)}
                        >
                          <Eye className="size-4" />
                          QA Review
                        </Button>
                        {item.status < 3 && (
                          <Button asChild variant="outline" className="flex-1">
                            <Link
                              to="/batches/$batchId/edit"
                              params={{ batchId: String(item.id) }}
                            >
                              <Pencil className="size-4" />
                              Edit
                            </Link>
                          </Button>
                        )}
                        {(item.status === 3 || item.status === 4) && (
                          <>
                            <Button asChild variant="outline" className="flex-1">
                              <Link
                                to="/batches/$batchId/print"
                                params={{ batchId: String(item.id) }}
                              >
                                <Printer className="size-4" />
                                Print
                              </Link>
                            </Button>
                            <Button asChild variant="outline" className="flex-1">
                              <Link
                                to="/batches/$batchId/scan"
                                params={{ batchId: String(item.id) }}
                              >
                                <ScanLine className="size-4" />
                                Scan
                              </Link>
                            </Button>
                          </>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                );
              })
            )}
          </div>
        </div>

        {/* 28px Central Hinge Gutter for iPhone Duo Inner Landscape (951×585) & Desktop */}
        {showDualPane && (
          <div
            data-testid="fold-gutter"
            aria-hidden="true"
            className="hidden h-full min-h-80 items-center justify-center min-[900px]:flex"
          >
            <div className="h-full w-px bg-border/60" />
          </div>
        )}

        {/* Right Detail Pane (>= 900px) */}
        {showDualPane && (
          <section
            aria-label="Batch QA inspection panel"
            className="hidden min-w-0 overflow-hidden rounded-xl border border-border bg-background shadow-xs min-[900px]:sticky min-[900px]:top-4 min-[900px]:flex min-[900px]:max-h-[calc(100dvh-2.5rem)] min-[900px]:flex-col"
          >
            <BatchQaPanel
              batchId={selectedBatchId}
              onClose={() => setSelectedBatchId(null)}
            />
          </section>
        )}
      </div>

      {/* Mobile / Portrait Sheet Drawer (< 900px) */}
      <Sheet
        open={selectedBatchId !== null && !isDualPane}
        onOpenChange={(open) => {
          if (!open) setSelectedBatchId(null);
        }}
      >
        <SheetContent
          side="right"
          className="w-[min(94vw,34rem)] overflow-hidden p-0"
        >
          <SheetHeader className="sr-only">
            <SheetTitle>Batch QA Inspection</SheetTitle>
            <SheetDescription>
              Review container QA weights, checklists, and electronic signatures.
            </SheetDescription>
          </SheetHeader>
          {selectedBatchId !== null && (
            <BatchQaPanel
              batchId={selectedBatchId}
              onClose={() => setSelectedBatchId(null)}
              inSheet
            />
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
