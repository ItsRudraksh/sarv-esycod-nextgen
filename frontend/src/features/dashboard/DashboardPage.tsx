import { Link } from '@tanstack/react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  AlertCircle,
  ArrowUpRight,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Database,
  FileSignature,
  FlaskConical,
  Layers,
  Package,
  Play,
  Plus,
  Printer,
  QrCode,
  Scale,
  ScrollText,
  ShieldCheck,
  Tag,
  Terminal,
  Users,
  Video,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import {
  DEBUG_MODE,
  MAX_PHASE,
  RECORDER_ENABLED,
  isPhaseEnabled,
  type AppPhase,
} from '../../lib/runtimeConfig';
import type { BatchStatusCode, DashboardSummary } from '../../lib/types';
import { useCurrentUser } from '../auth/authQueries';
import { useLiveTestRunner } from '../live-tester/LiveTestRunnerContext';
import type { PhaseNumber } from '../live-tester/phaseSuites';
import { useBatches, useChecklists } from '../batches/batchQueries';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';

export const dashboardKeys = {
  summary: ['dashboard', 'summary'] as const,
};

interface DebugSuiteItem {
  phaseNumber: PhaseNumber;
  label: string;
  title: string;
  scope: string;
}

const DEBUG_TEST_SUITES: DebugSuiteItem[] = [
  {
    phaseNumber: 1,
    label: 'Phase 1',
    title: 'Users, Roles & Master Data',
    scope: 'Session sign-in, role permissions, auto-lock, manufacturers, catalog, and products.',
  },
  {
    phaseNumber: 2,
    label: 'Phase 2',
    title: 'Batch Workflow & E-Signatures',
    scope: 'Five-stage batch tracking, container weights, QA checklists, and 21 CFR Part 11 sign-off.',
  },
  {
    phaseNumber: 3,
    label: 'Phase 3',
    title: 'Signed QR Codes & Print Center',
    scope: 'Tamper-proof drum QR labels, public verification certificates, and controlled PDF/ZPL prints.',
  },
  {
    phaseNumber: 4,
    label: 'Phase 4',
    title: 'Audit Trail & Quick Search',
    scope: 'Permanent change history with field-level diffs, CSV export, and Ctrl+K quick jump.',
  },
  {
    phaseNumber: 5,
    label: 'Phase 5',
    title: 'Security, Mobile & Installable App',
    scope: 'Dark mode, responsive layouts, offline-ready app shell, and encrypted HTTPS delivery.',
  },
];

function formatShortTimestamp(iso?: string | null): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, {
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function DashboardPage() {
  const queryClient = useQueryClient();
  const { data: user } = useCurrentUser();
  const {
    isRunning,
    recordEnabled,
    phaseScores,
    setRecordEnabled,
    runPhase,
    runFullSuite,
  } = useLiveTestRunner();

  const phase2Enabled = isPhaseEnabled(2);
  const phase3Enabled = isPhaseEnabled(3);
  const phase4Enabled = isPhaseEnabled(4);

  const { data: summary, isLoading, isError } = useQuery({
    queryKey: dashboardKeys.summary,
    queryFn: () => apiFetch<DashboardSummary>('/api/v1/dashboard/summary'),
  });
  const batchesQuery = useBatches();
  const checklistsQuery = useChecklists(true);

  const canViewAudit =
    phase4Enabled && (user?.groupCode === 'ADMIN' || user?.groupCode === 'MANAGER');

  const allBatches = batchesQuery.data ?? [];
  const countByStatus = (code: BatchStatusCode) =>
    allBatches.filter((b) => b.status === code).length;

  const forProductionCount = summary?.batchesForProduction ?? countByStatus(1);
  const forQaCount = summary?.batchesForQa ?? countByStatus(2);
  const approvedCount = summary?.batchesApproved ?? countByStatus(3);
  const activeChecklistsCount =
    summary?.activeChecklists ?? summary?.checklists ?? checklistsQuery.data?.length ?? 0;

  const pendingQaItems =
    summary?.pendingQaQueue && summary.pendingQaQueue.length > 0
      ? summary.pendingQaQueue
      : allBatches
          .filter((b) => b.status === 2)
          .slice(0, 5)
          .map((b) => ({
            id: b.id,
            batchNo: b.batchNo,
            productCode: b.productCode,
            productName: b.productName,
            containerCount: b.containerCount,
            submittedAt: b.updatedAt ?? b.mfgDate ?? null,
            mfgDate: b.mfgDate ?? null,
          }));

  const recentSignatures = summary?.recentSignatures ?? [];

  const batchQueueKpis = [
    {
      label: 'In Production',
      value: forProductionCount,
      status: 1 as BatchStatusCode,
      icon: FlaskConical,
      note: 'Open for container entry',
      accent: 'text-foreground',
    },
    {
      label: 'Awaiting QA Review',
      value: forQaCount,
      status: 2 as BatchStatusCode,
      icon: Clock,
      note: 'Waiting for weight checks & sign-off',
      accent: 'text-warning',
    },
    {
      label: 'QA Approved',
      value: approvedCount,
      status: 3 as BatchStatusCode,
      icon: ShieldCheck,
      note: 'Cleared for label printing',
      accent: 'text-success',
    },
  ];

  const complianceKpis = [
    {
      minPhase: 4 as AppPhase,
      label: 'Audit Events (Total / 24h)',
      value: summary?.totalAuditEvents ?? 0,
      sub: `+${summary?.auditEventsLast24h ?? 0} in last 24h`,
      icon: ScrollText,
      to: canViewAudit ? ('/audit' as const) : undefined,
      accent: 'text-primary',
    },
    {
      minPhase: 3 as AppPhase,
      label: 'QR Scans (Verified / 24h)',
      value: summary?.totalMatchedVerifications ?? 0,
      sub:
        (summary?.totalFailedVerifications ?? 0) > 0
          ? `${summary?.verificationsLast24h ?? 0} in 24h • ${summary?.totalFailedVerifications ?? 0} failed`
          : `${summary?.verificationsLast24h ?? 0} scans in last 24h`,
      icon: QrCode,
      to: phase2Enabled ? ('/batches' as const) : undefined,
      accent: 'text-success',
    },
    {
      minPhase: 3 as AppPhase,
      label: 'Labels Printed',
      value: summary?.totalPrintEvents ?? 0,
      sub: `${summary?.reprintEvents ?? 0} controlled reprint(s)`,
      icon: Printer,
      to: phase2Enabled ? ('/batches' as const) : undefined,
      accent: 'text-foreground',
    },
    {
      minPhase: 4 as AppPhase,
      label: 'Electronic Signatures',
      value: summary?.totalElectronicSignatures ?? 0,
      sub: 'Permanent QA & reprint sign-offs',
      icon: FileSignature,
      to: canViewAudit ? ('/audit' as const) : undefined,
      accent: 'text-foreground',
    },
  ].filter((item) => isPhaseEnabled(item.minPhase));

  const kpiCards = [
    {
      minPhase: 2 as AppPhase,
      label: 'Total Batches',
      value: summary?.batches ?? allBatches.length,
      to: '/batches' as const,
      icon: FlaskConical,
      note: 'Across all workflow stages',
    },
    {
      minPhase: 2 as AppPhase,
      label: 'QA Checklists',
      value: activeChecklistsCount,
      to: '/checklists' as const,
      icon: ClipboardCheck,
      note: 'Active inspection templates',
    },
    {
      minPhase: 1 as AppPhase,
      label: 'Products',
      value: summary?.products,
      to: '/products' as const,
      icon: Package,
      note: 'Registered APIs & formulations',
    },
    {
      minPhase: 1 as AppPhase,
      label: 'Manufacturers',
      value: summary?.manufacturers,
      to: '/manufacturers' as const,
      icon: Building2,
      note: 'Licensed manufacturing sites',
    },
    {
      minPhase: 1 as AppPhase,
      label: 'Categories',
      value: summary?.categories,
      to: '/catalog' as const,
      icon: Layers,
      note: 'Therapeutic & API groups',
    },
    {
      minPhase: 1 as AppPhase,
      label: 'Product Types',
      value: summary?.productTypes,
      to: '/catalog' as const,
      icon: Tag,
      note: 'Brand & dosage types',
    },
    {
      minPhase: 1 as AppPhase,
      label: 'Units (UOM)',
      value: summary?.uoms,
      to: '/catalog' as const,
      icon: Scale,
      note: 'Standard measurement units',
    },
    {
      minPhase: 1 as AppPhase,
      label: 'Users',
      value: summary?.users,
      to: user?.groupCode === 'ADMIN' ? ('/users' as const) : undefined,
      icon: Users,
      note: 'Team accounts & roles',
    },
  ].filter((item) => isPhaseEnabled(item.minPhase));

  const visibleDebugSuites = DEBUG_TEST_SUITES.filter((s) => s.phaseNumber <= MAX_PHASE);

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="cyan">21 CFR Part 11</Badge>
            <span className="font-mono-tabular text-xs text-muted-foreground">
              M/s Sarv Biolabs Private Limited
            </span>
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
            Operations Overview
          </h1>
          <p className="text-sm text-muted-foreground">
            Welcome back{user ? `, ${user.displayName}` : ''}. Track active batches, QA sign-offs,
            label printing, and compliance activity.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {phase2Enabled && (
            <>
              <Button asChild>
                <Link to="/batches/new">
                  <Plus className="size-4" />
                  New Batch
                </Link>
              </Button>
              <Button asChild variant="outline">
                <Link to="/batches">
                  <FlaskConical className="size-4" />
                  Batch Queue
                </Link>
              </Button>
            </>
          )}
          {canViewAudit && (
            <Button asChild variant="outline">
              <Link to="/audit">
                <ScrollText className="size-4" />
                Audit Trail
              </Link>
            </Button>
          )}
        </div>
      </div>

      {isError && (
        <Alert variant="destructive">
          <AlertCircle className="size-4" />
          <AlertTitle>Couldn&apos;t load dashboard metrics</AlertTitle>
          <AlertDescription>
            Check your connection to the server and refresh the page.
          </AlertDescription>
        </Alert>
      )}

      {/* Batch Queue KPI Strip (Phase 2+) */}
      {phase2Enabled && (
        <section aria-label="Batch workflow queue metrics">
          <div className="grid grid-cols-1 gap-3.5 @sm/main:grid-cols-3">
            {batchQueueKpis.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.label}
                  to="/batches"
                  search={{ status: item.status }}
                  className="block rounded-xl focus-visible:outline-2 focus-visible:outline-ring"
                >
                  <Card className="h-full border-primary/20 bg-card transition-colors hover:border-primary/50">
                    <CardHeader className="flex flex-row items-start justify-between space-y-0 pb-2">
                      <CardDescription className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        {item.label}
                      </CardDescription>
                      <div className="flex size-8 items-center justify-center rounded-lg bg-sarv-cyan-soft text-primary">
                        <Icon className="size-4" aria-hidden="true" />
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-1">
                      <div className="flex items-baseline justify-between gap-2">
                        {isLoading && batchesQuery.isLoading ? (
                          <Skeleton className="h-8 w-16 rounded-md" />
                        ) : (
                          <p
                            className={`font-mono-tabular text-3xl font-bold tracking-tight ${item.accent}`}
                          >
                            {item.value}
                          </p>
                        )}
                        <ArrowUpRight className="size-4 text-muted-foreground" aria-hidden="true" />
                      </div>
                      <p className="text-xs text-muted-foreground">{item.note}</p>
                    </CardContent>
                  </Card>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {/* Compliance & Operations Activity (Phase 2+ for QA Queue, Phase 3+ for Print/Scan KPIs, Phase 4+ for Audit/Signatures) */}
      {(phase2Enabled || phase3Enabled) && (
        <section
          aria-label="Compliance and audit activity"
          data-testid="bento-compliance-section"
          className="space-y-4"
        >
          {complianceKpis.length > 0 && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold tracking-tight text-foreground">
                    Compliance &amp; Activity
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    Live counts for QR label verifications, controlled prints
                    {phase4Enabled ? ', audit entries, and electronic signatures' : ''}.
                  </p>
                </div>
                {canViewAudit && (
                  <Button asChild size="sm" variant="outline" className="h-8 text-xs">
                    <Link to="/audit">
                      <ScrollText className="size-3.5" aria-hidden="true" />
                      Open Audit Trail
                    </Link>
                  </Button>
                )}
              </div>

              <div
                className={
                  complianceKpis.length <= 2
                    ? 'grid grid-cols-1 gap-3.5 @sm/main:grid-cols-2'
                    : 'grid grid-cols-1 gap-3.5 @sm/main:grid-cols-2 @2xl/main:grid-cols-4'
                }
              >
                {complianceKpis.map((item) => {
                  const Icon = item.icon;
                  const inner = (
                    <Card className="h-full border-border bg-card transition-colors hover:border-primary/40">
                      <CardHeader className="flex flex-row items-start justify-between space-y-0 pb-2">
                        <CardDescription className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                          {item.label}
                        </CardDescription>
                        <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-sarv-cyan-soft text-primary">
                          <Icon className="size-4" aria-hidden="true" />
                        </div>
                      </CardHeader>
                      <CardContent className="space-y-1">
                        <div className="flex items-baseline justify-between gap-2">
                          {isLoading ? (
                            <Skeleton className="h-8 w-16 rounded-md" />
                          ) : (
                            <p
                              className={`font-mono-tabular text-3xl font-bold tracking-tight ${item.accent}`}
                            >
                              {item.value.toLocaleString()}
                            </p>
                          )}
                          {item.to && (
                            <ArrowUpRight
                              className="size-4 text-muted-foreground"
                              aria-hidden="true"
                            />
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground">{item.sub}</p>
                      </CardContent>
                    </Card>
                  );

                  return item.to ? (
                    <Link
                      key={item.label}
                      to={item.to}
                      className="block rounded-xl focus-visible:outline-2 focus-visible:outline-ring"
                    >
                      {inner}
                    </Link>
                  ) : (
                    <div key={item.label}>{inner}</div>
                  );
                })}
              </div>
            </>
          )}

          {/* Action Queue + Electronic Signatures Timeline */}
          <div className="grid grid-cols-1 gap-4 @3xl/main:grid-cols-12">
            {phase2Enabled && (
              <Card
                className={
                  phase4Enabled ? 'min-w-0 @3xl/main:col-span-6' : 'min-w-0 @3xl/main:col-span-12'
                }
                data-testid="pending-qa-queue-card"
              >
                <CardHeader className="flex flex-row items-start justify-between gap-2 space-y-0 pb-3">
                  <div className="min-w-0">
                    <CardTitle className="text-base">Waiting for QA Review</CardTitle>
                    <CardDescription>
                      Batches ready for QA weight checks and checklist approval.
                    </CardDescription>
                  </div>
                  <Button asChild size="sm" variant="outline" className="h-8 shrink-0 text-xs">
                    <Link to="/batches" search={{ status: 2 }}>
                      Open Queue
                      <ArrowUpRight className="size-3.5" aria-hidden="true" />
                    </Link>
                  </Button>
                </CardHeader>
                <CardContent className="space-y-2">
                  {pendingQaItems.length === 0 ? (
                    <Empty className="py-6">
                      <EmptyHeader>
                        <EmptyMedia variant="icon">
                          <CheckCircle2 className="size-5 text-success" aria-hidden="true" />
                        </EmptyMedia>
                        <EmptyTitle>All caught up</EmptyTitle>
                        <EmptyDescription>
                          No batches are waiting for QA sign-off right now.
                        </EmptyDescription>
                      </EmptyHeader>
                    </Empty>
                  ) : (
                    pendingQaItems.slice(0, 5).map((item) => (
                      <Link
                        key={item.id}
                        to="/batches"
                        search={{ status: 2 }}
                        className="flex items-center justify-between gap-3 rounded-lg border border-border bg-surface px-3.5 py-2.5 transition-colors hover:border-primary/40 hover:bg-sarv-cyan-soft/30"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono-tabular text-xs font-bold text-primary">
                              {item.batchNo}
                            </span>
                            <Badge variant="warning" className="text-[10px]">
                              For QA
                            </Badge>
                          </div>
                          <p className="truncate text-xs text-muted-foreground">
                            {item.productName}
                          </p>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="font-mono-tabular text-xs font-semibold text-foreground">
                            {item.containerCount} drum{item.containerCount === 1 ? '' : 's'}
                          </p>
                          {(item.submittedAt ?? item.mfgDate) && (
                            <p className="font-mono-tabular text-[10px] text-muted-foreground">
                              {formatShortTimestamp(item.submittedAt ?? item.mfgDate)}
                            </p>
                          )}
                        </div>
                      </Link>
                    ))
                  )}
                </CardContent>
              </Card>
            )}

            {phase4Enabled && (
              <Card
                className="min-w-0 @3xl/main:col-span-6"
                data-testid="recent-signatures-card"
              >
                <CardHeader className="flex flex-row items-start justify-between gap-2 space-y-0 pb-3">
                  <div className="min-w-0">
                    <CardTitle className="text-base">Recent Electronic Signatures</CardTitle>
                    <CardDescription>
                      Latest password-verified approvals and controlled reprints.
                    </CardDescription>
                  </div>
                  {canViewAudit && (
                    <Button asChild size="sm" variant="outline" className="h-8 shrink-0 text-xs">
                      <Link to="/audit">
                        View Audit
                        <ArrowUpRight className="size-3.5" aria-hidden="true" />
                      </Link>
                    </Button>
                  )}
                </CardHeader>
                <CardContent className="space-y-2">
                  {recentSignatures.length === 0 ? (
                    <Empty className="py-6">
                      <EmptyHeader>
                        <EmptyMedia variant="icon">
                          <FileSignature className="size-5" aria-hidden="true" />
                        </EmptyMedia>
                        <EmptyTitle>No signatures yet</EmptyTitle>
                        <EmptyDescription>
                          QA approvals and controlled reprints will appear here as they happen.
                        </EmptyDescription>
                      </EmptyHeader>
                    </Empty>
                  ) : (
                    recentSignatures.slice(0, 5).map((sig) => (
                      <div
                        key={sig.id}
                        className="flex items-start justify-between gap-3 rounded-lg border border-border bg-surface px-3.5 py-2.5"
                      >
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="truncate text-xs font-bold text-foreground">
                              {sig.actorName}
                            </span>
                            <Badge variant="success" className="max-w-full truncate text-[10px]">
                              {sig.actionType}
                            </Badge>
                          </div>
                          <p className="break-words text-[11px] leading-snug text-muted-foreground">
                            {sig.meaning}
                          </p>
                          <p className="truncate font-mono-tabular text-[10px] text-muted-foreground">
                            {sig.entityType} #{sig.entityId}
                          </p>
                        </div>
                        <span className="shrink-0 font-mono-tabular text-[10px] text-muted-foreground">
                          {formatShortTimestamp(sig.signedAt)}
                        </span>
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>
            )}
          </div>
        </section>
      )}

      {/* Master Data & Platform KPI Grid */}
      <section aria-label="Master data summary metrics">
        <div className="grid grid-cols-1 gap-3.5 @sm/main:grid-cols-2 @2xl/main:grid-cols-4">
          {kpiCards.map((item) => {
            const Icon = item.icon;
            const inner = (
              <Card className="h-full bg-card transition-colors hover:border-primary/40">
                <CardHeader className="flex flex-row items-start justify-between space-y-0 pb-2">
                  <CardDescription className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    {item.label}
                  </CardDescription>
                  <div className="flex size-8 items-center justify-center rounded-lg bg-sarv-cyan-soft text-primary">
                    <Icon className="size-4" aria-hidden="true" />
                  </div>
                </CardHeader>
                <CardContent className="space-y-1">
                  <div className="flex items-baseline justify-between gap-2">
                    {isLoading ? (
                      <Skeleton className="h-8 w-16 rounded-md" />
                    ) : (
                      <p className="font-mono-tabular text-3xl font-bold tracking-tight text-foreground">
                        {item.value ?? 0}
                      </p>
                    )}
                    {item.to && (
                      <ArrowUpRight className="size-4 text-muted-foreground" aria-hidden="true" />
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">{item.note}</p>
                </CardContent>
              </Card>
            );

            return item.to ? (
              <Link
                key={item.label}
                to={item.to}
                className="block rounded-xl focus-visible:outline-2 focus-visible:outline-ring"
              >
                {inner}
              </Link>
            ) : (
              <div key={item.label}>{inner}</div>
            );
          })}
        </div>
      </section>

      {/* Lower Row: Quick Actions (+ Opt-In Debug & Live Tester ONLY when VITE_DEBUG_MODE=true) */}
      <div className="grid grid-cols-1 gap-5 @3xl/main:grid-cols-12">
        <Card className={DEBUG_MODE ? '@3xl/main:col-span-5' : '@3xl/main:col-span-12'}>
          <CardHeader>
            <CardTitle>Quick Actions</CardTitle>
            <CardDescription>
              Jump directly to common production, QA, and master data tasks.
            </CardDescription>
          </CardHeader>
          <CardContent
            className={
              DEBUG_MODE
                ? 'space-y-2.5'
                : 'grid grid-cols-1 gap-2.5 @lg/main:grid-cols-2 @3xl/main:grid-cols-3'
            }
          >
            {phase2Enabled && (
              <Link
                to="/batches"
                className="flex min-h-14 items-center justify-between gap-3 rounded-xl border border-border bg-surface px-4 py-3 transition-colors hover:border-primary/40 hover:bg-sarv-cyan-soft/40"
              >
                <div className="min-w-0">
                  <p className="text-sm font-bold text-foreground">Batch Queue &amp; QA Review</p>
                  <p className="truncate text-xs text-muted-foreground">
                    Check container weights, fill QA checklists, and sign off batches
                  </p>
                </div>
                <ArrowUpRight className="size-4 shrink-0 text-primary" />
              </Link>
            )}

            {canViewAudit && (
              <Link
                to="/audit"
                className="flex min-h-14 items-center justify-between gap-3 rounded-xl border border-border bg-surface px-4 py-3 transition-colors hover:border-primary/40 hover:bg-sarv-cyan-soft/40"
              >
                <div className="min-w-0">
                  <p className="text-sm font-bold text-foreground">Audit Trail</p>
                  <p className="truncate text-xs text-muted-foreground">
                    Filter activity logs, inspect field changes, and export CSV reports
                  </p>
                </div>
                <ArrowUpRight className="size-4 shrink-0 text-primary" />
              </Link>
            )}

            {phase2Enabled && (
              <Link
                to="/checklists"
                className="flex min-h-14 items-center justify-between gap-3 rounded-xl border border-border bg-surface px-4 py-3 transition-colors hover:border-primary/40 hover:bg-sarv-cyan-soft/40"
              >
                <div className="min-w-0">
                  <p className="text-sm font-bold text-foreground">QA Checklists</p>
                  <p className="truncate text-xs text-muted-foreground">
                    Configure Yes/No/NA, dropdown, and multi-choice inspection items
                  </p>
                </div>
                <ArrowUpRight className="size-4 shrink-0 text-primary" />
              </Link>
            )}

            <Link
              to="/products"
              className="flex min-h-14 items-center justify-between gap-3 rounded-xl border border-border bg-surface px-4 py-3 transition-colors hover:border-primary/40 hover:bg-sarv-cyan-soft/40"
            >
              <div className="min-w-0">
                <p className="text-sm font-bold text-foreground">Products &amp; UPICs</p>
                <p className="truncate text-xs text-muted-foreground">
                  Manage product formulas, verify UPIC codes, and approve for production
                </p>
              </div>
              <ArrowUpRight className="size-4 shrink-0 text-primary" />
            </Link>

            <Link
              to="/manufacturers"
              className="flex min-h-14 items-center justify-between gap-3 rounded-xl border border-border bg-surface px-4 py-3 transition-colors hover:border-primary/40 hover:bg-sarv-cyan-soft/40"
            >
              <div className="min-w-0">
                <p className="text-sm font-bold text-foreground">Manufacturers &amp; Sites</p>
                <p className="truncate text-xs text-muted-foreground">
                  Drug Licence, GSTIN, GS1 prefix, and label format numbers
                </p>
              </div>
              <ArrowUpRight className="size-4 shrink-0 text-primary" />
            </Link>

            {user?.groupCode === 'ADMIN' && (
              <Link
                to="/users"
                className="flex min-h-14 items-center justify-between gap-3 rounded-xl border border-border bg-surface px-4 py-3 transition-colors hover:border-primary/40 hover:bg-sarv-cyan-soft/40"
              >
                <div className="min-w-0">
                  <p className="text-sm font-bold text-foreground">Users &amp; Access</p>
                  <p className="truncate text-xs text-muted-foreground">
                    Create team accounts, assign permissions, and unlock sessions
                  </p>
                </div>
                <ArrowUpRight className="size-4 shrink-0 text-primary" />
              </Link>
            )}
          </CardContent>
        </Card>

        {DEBUG_MODE && (
          <Card className="min-w-0 overflow-hidden border-dashed border-primary/40 @3xl/main:col-span-7">
            <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0">
                <div className="mb-1 flex items-center gap-2">
                  <Badge variant="outline" className="gap-1 font-mono-tabular text-[10px]">
                    <Terminal className="size-3" aria-hidden="true" />
                    DEBUG MODE
                  </Badge>
                  <Badge variant="secondary" className="font-mono-tabular text-[10px]">
                    Phase Lock: 1–{MAX_PHASE}
                  </Badge>
                </div>
                <CardTitle>Live Test Runner &amp; Dev Tools</CardTitle>
                <CardDescription>
                  Enabled only via launch flag (<code>-DebugMode</code>). Hidden from standard and
                  company demo UI.
                </CardDescription>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {user?.groupCode === 'ADMIN' && (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="min-h-9 gap-1.5 text-xs"
                        disabled={isRunning}
                        onClick={async () => {
                          try {
                            const res = await apiFetch<{ counts?: Record<string, number> }>(
                              '/api/v1/dev/seed',
                              { method: 'POST' },
                            );
                            await queryClient.invalidateQueries();
                            toast.success(
                              `Sample data ready: ${res.counts?.products ?? 0} products, ${res.counts?.batches ?? 0} batches`,
                            );
                          } catch {
                            toast.error(
                              'Failed to seed sample data (ensure dev profile is active).',
                            );
                          }
                        }}
                      >
                        <Database className="size-3.5" aria-hidden="true" />
                        Seed Dev Data
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>Populate sample records in local dev mode</TooltipContent>
                  </Tooltip>
                )}

                {RECORDER_ENABLED && (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        type="button"
                        size="sm"
                        variant={recordEnabled ? 'destructive' : 'outline'}
                        className="min-h-9 gap-1.5 text-xs"
                        disabled={isRunning}
                        onClick={() => setRecordEnabled(!recordEnabled)}
                        aria-pressed={recordEnabled}
                      >
                        <Video className="size-3.5" aria-hidden="true" />
                        {recordEnabled ? 'Rec On' : 'Record Tab'}
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>Record this browser tab as .webm during live tests</TooltipContent>
                  </Tooltip>
                )}

                <Button
                  type="button"
                  size="sm"
                  className="min-h-9 gap-1.5 text-xs"
                  disabled={isRunning}
                  onClick={() => void runFullSuite()}
                >
                  <Play className="size-3.5" aria-hidden="true" />
                  Run Live Tests
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {visibleDebugSuites.map((item) => {
                const score = phaseScores[item.phaseNumber];
                return (
                  <div
                    key={item.label}
                    className="flex items-start gap-3 rounded-xl border border-border bg-surface/60 px-3.5 py-2.5 sm:px-4"
                  >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono-tabular text-xs font-semibold text-primary">
                          {item.label}
                        </span>
                        <span className="text-sm font-bold text-foreground">{item.title}</span>
                        <div className="ml-auto flex flex-wrap items-center gap-1.5">
                          {score && (
                            <Badge
                              variant={score.failed === 0 ? 'success' : 'destructive'}
                              className="font-mono-tabular text-[10px]"
                            >
                              {score.passed}/{score.total}{' '}
                              {score.failed === 0 ? 'Passed' : 'Failed'}
                            </Badge>
                          )}
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-7 gap-1 px-2.5 text-xs"
                            disabled={isRunning}
                            onClick={() => void runPhase(item.phaseNumber)}
                            aria-label={`Test ${item.title}`}
                          >
                            <Play className="size-3" aria-hidden="true" />
                            Test
                          </Button>
                        </div>
                      </div>
                      <p className="text-xs leading-relaxed text-muted-foreground">{item.scope}</p>
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
