import { Link } from '@tanstack/react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  ArrowUpRight,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Database,
  Clock,
  FlaskConical,
  Layers,
  Package,
  Play,
  Plus,
  Scale,
  ShieldCheck,
  Tag,
  Users,
  Video,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import type { BatchStatusCode, DashboardSummary } from '../../lib/types';
import { useCurrentUser } from '../auth/authQueries';
import { useLiveTestRunner } from '../live-tester/LiveTestRunnerContext';
import type { PhaseNumber } from '../live-tester/phaseSuites';
import { useBatches, useChecklists } from '../batches/batchQueries';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../../components/ui/card';

export const dashboardKeys = {
  summary: ['dashboard', 'summary'] as const,
};

interface PhaseItem {
  phaseNumber: number;
  phase: string;
  title: string;
  scope: string;
  status: 'active' | 'queued';
}

const ROADMAP_PHASES: PhaseItem[] = [
  {
    phaseNumber: 1,
    phase: 'Phase 1',
    title: 'Identity, RBAC & Master Data',
    scope: 'Session CSRF auth, 2-layer RBAC, idle lock, manufacturers, catalog & products.',
    status: 'active',
  },
  {
    phaseNumber: 2,
    phase: 'Phase 2',
    title: 'Batch Workflow & 21 CFR Part 11',
    scope: '5-state batch lifecycle, container weight grid, QA checklists & dual e-signatures.',
    status: 'active',
  },
  {
    phaseNumber: 3,
    phase: 'Phase 3',
    title: 'Ed25519 QR Engine & Print Center',
    scope: '14-field signed QR codes, public /verify portal, PDF & Zebra ZPL audited prints.',
    status: 'active',
  },
  {
    phaseNumber: 4,
    phase: 'Phase 4',
    title: 'Immutable Audit Trail & Analytics',
    scope: 'Virtualized jOOQ audit explorer over 162k+ rows and command palette.',
    status: 'queued',
  },
  {
    phaseNumber: 5,
    phase: 'Phase 5',
    title: 'Hardening, ETL & Production Go-Live',
    scope: 'Full iPhone Duo visual QA, OWASP audit, legacy migration & Caddy TLS deployment.',
    status: 'queued',
  },
];

export function DashboardPage() {
  const isDevMode = import.meta.env.DEV;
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
  const { data: summary, isLoading, isError } = useQuery({
    queryKey: dashboardKeys.summary,
    queryFn: () => apiFetch<DashboardSummary>('/api/v1/dashboard/summary'),
  });
  const batchesQuery = useBatches();
  const checklistsQuery = useChecklists(true);

  const allBatches = batchesQuery.data ?? [];
  const countByStatus = (code: BatchStatusCode) =>
    allBatches.filter((b) => b.status === code).length;

  const forProductionCount = summary?.batchesForProduction ?? countByStatus(1);
  const forQaCount = summary?.batchesForQa ?? countByStatus(2);
  const approvedCount = summary?.batchesApproved ?? countByStatus(3);
  const activeChecklistsCount =
    summary?.activeChecklists ?? summary?.checklists ?? checklistsQuery.data?.length ?? 0;

  const batchQueueKpis = [
    {
      label: 'For Production',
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
      note: 'Pending GWQ & checklist sign-off',
      accent: 'text-warning',
    },
    {
      label: 'QA Approved',
      value: approvedCount,
      status: 3 as BatchStatusCode,
      icon: ShieldCheck,
      note: 'Signed under 21 CFR Part 11',
      accent: 'text-success',
    },
  ];

  const kpiCards = [
    {
      label: 'Total Batches',
      value: summary?.batches ?? allBatches.length,
      to: '/batches' as const,
      icon: FlaskConical,
      note: '5-state controlled workflow',
    },
    {
      label: 'QA Checklists',
      value: activeChecklistsCount,
      to: '/checklists' as const,
      icon: ClipboardCheck,
      note: 'Active GMP inspection templates',
    },
    {
      label: 'Products',
      value: summary?.products,
      to: '/products' as const,
      icon: Package,
      note: 'Master formulations & UPICs',
    },
    {
      label: 'Manufacturers',
      value: summary?.manufacturers,
      to: '/manufacturers' as const,
      icon: Building2,
      note: 'Registered GMP sites',
    },
    {
      label: 'Categories',
      value: summary?.categories,
      to: '/catalog' as const,
      icon: Layers,
      note: 'Therapeutic & API groups',
    },
    {
      label: 'Product Types',
      value: summary?.productTypes,
      to: '/catalog' as const,
      icon: Tag,
      note: 'Brand & dosage classifications',
    },
    {
      label: 'UOMs',
      value: summary?.uoms,
      to: '/catalog' as const,
      icon: Scale,
      note: 'Controlled measurement units',
    },
    {
      label: 'Users',
      value: summary?.users,
      to: user?.groupCode === 'ADMIN' ? ('/users' as const) : undefined,
      icon: Users,
      note: 'Active & provisioned accounts',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="cyan">Phase 3 Active</Badge>
            <span className="font-mono-tabular text-xs text-muted-foreground">
              M/s Sarv Biolabs Private Limited
            </span>
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
            Operations Overview
          </h1>
          <p className="text-sm text-muted-foreground">
            Welcome back{user ? `, ${user.displayName}` : ''}. Monitor batch production queues, QA
            approvals, and master data readiness.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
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
        </div>
      </div>

      {isError && (
        <div
          role="alert"
          className="rounded-xl border border-destructive/30 bg-destructive-soft px-4 py-3 text-sm text-destructive"
        >
          Unable to load dashboard summary metrics from the server. Check backend connectivity and
          refresh.
        </div>
      )}

      {/* Phase 2 Batch Queue KPI Strip */}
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
                <Card className="h-full border-primary/20 bg-background transition-colors hover:border-primary/50">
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
                        <div className="h-8 w-16 animate-pulse rounded-md bg-surface-subtle" />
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

      {/* Master Data & Platform KPI Grid */}
      <section aria-label="Master data summary metrics">
        <div className="grid grid-cols-1 gap-3.5 @sm/main:grid-cols-2 @2xl/main:grid-cols-4">
          {kpiCards.map((item) => {
            const Icon = item.icon;
            const inner = (
              <Card className="h-full transition-colors hover:border-primary/40">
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
                      <div className="h-8 w-16 animate-pulse rounded-md bg-surface-subtle" />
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

      {/* Lower Bento Row: Quick Actions + Phase 1–5 Readiness */}
      <div className="grid grid-cols-1 gap-5 @3xl/main:grid-cols-12">
        <Card className="@3xl/main:col-span-5">
          <CardHeader>
            <CardTitle>Quick Actions</CardTitle>
            <CardDescription>
              Direct entry points into controlled Phase 1, Phase 2 &amp; Phase 3 modules.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            <Link
              to="/batches"
              className="flex min-h-14 items-center justify-between gap-3 rounded-xl border border-border bg-surface px-4 py-3 transition-colors hover:border-primary/40 hover:bg-sarv-cyan-soft/40"
            >
              <div className="min-w-0">
                <p className="text-sm font-bold text-foreground">Batch Queue &amp; QA Review</p>
                <p className="truncate text-xs text-muted-foreground">
                  Inspect GWQ tolerances, evaluate checklists &amp; execute e-signatures
                </p>
              </div>
              <ArrowUpRight className="size-4 shrink-0 text-primary" />
            </Link>

            <Link
              to="/checklists"
              className="flex min-h-14 items-center justify-between gap-3 rounded-xl border border-border bg-surface px-4 py-3 transition-colors hover:border-primary/40 hover:bg-sarv-cyan-soft/40"
            >
              <div className="min-w-0">
                <p className="text-sm font-bold text-foreground">QA Checklist Templates</p>
                <p className="truncate text-xs text-muted-foreground">
                  Manage Yes/No/NA, Dropdown, and Multi-Choice inspection items
                </p>
              </div>
              <ArrowUpRight className="size-4 shrink-0 text-primary" />
            </Link>

            <Link
              to="/products"
              className="flex min-h-14 items-center justify-between gap-3 rounded-xl border border-border bg-surface px-4 py-3 transition-colors hover:border-primary/40 hover:bg-sarv-cyan-soft/40"
            >
              <div className="min-w-0">
                <p className="text-sm font-bold text-foreground">Product Master &amp; UPICs</p>
                <p className="truncate text-xs text-muted-foreground">
                  Create products, verify 19-char UPICs, and approve formulations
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
                  Drug Licence, GSTIN, GS1 prefix &amp; controlled print format numbers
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
                  <p className="text-sm font-bold text-foreground">Users &amp; 2-Layer RBAC</p>
                  <p className="truncate text-xs text-muted-foreground">
                    Provision accounts, assign capability toggles &amp; unlock locked sessions
                  </p>
                </div>
                <ArrowUpRight className="size-4 shrink-0 text-primary" />
              </Link>
            )}
          </CardContent>
        </Card>

        <Card className="min-w-0 overflow-hidden @3xl/main:col-span-7">
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <CardTitle>Phase 1–5 Platform Readiness</CardTitle>
              <CardDescription>
                Incremental rollout status &amp; live in-browser E2E test runner (Phases 1–3).
              </CardDescription>
            </div>
            {isDevMode && (
              <div className="flex flex-wrap items-center gap-2">
                {user?.groupCode === 'ADMIN' && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="min-h-9 gap-1.5 text-xs"
                    disabled={isRunning}
                    onClick={async () => {
                      try {
                        const res = await apiFetch<{ counts?: Record<string, number> }>('/api/v1/dev/seed', {
                          method: 'POST',
                        });
                        await queryClient.invalidateQueries();
                        toast.success(
                          `Dev data ready: ${res.counts?.products ?? 0} products, ${res.counts?.batches ?? 0} batches`,
                        );
                      } catch {
                        toast.error('Failed to seed dev data (ensure backend runs with SPRING_PROFILES_ACTIVE=dev).');
                      }
                    }}
                  >
                    <Database className="size-3.5" aria-hidden="true" />
                    Seed Dev Data
                  </Button>
                )}
                <Button
                  type="button"
                  size="sm"
                  variant={recordEnabled ? 'destructive' : 'outline'}
                  className="min-h-9 gap-1.5 text-xs"
                  disabled={isRunning}
                  onClick={() => setRecordEnabled(!recordEnabled)}
                  aria-pressed={recordEnabled}
                  title="Record this browser tab as .webm during the live test run"
                >
                  <Video className="size-3.5" aria-hidden="true" />
                  {recordEnabled ? 'Rec On' : 'Record Tab'}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  className="min-h-9 gap-1.5 text-xs"
                  disabled={isRunning}
                  onClick={() => void runFullSuite()}
                >
                  <Play className="size-3.5" aria-hidden="true" />
                  Test Full (Ph 1–3)
                </Button>
              </div>
            )}
          </CardHeader>
          <CardContent className="space-y-3">
            {ROADMAP_PHASES.map((item) => {
              const testable = isDevMode && item.status === 'active' && item.phaseNumber <= 3;
              const score = testable
                ? phaseScores[item.phaseNumber as PhaseNumber]
                : undefined;
              return (
                <div
                  key={item.phase}
                  className="flex items-start gap-3 rounded-xl border border-border bg-surface/60 px-3.5 py-3 sm:px-4"
                >
                  <div className="mt-0.5 shrink-0">
                    {item.status === 'active' ? (
                      <CheckCircle2 className="size-4 text-success" aria-hidden="true" />
                    ) : (
                      <Clock className="size-4 text-muted-foreground" aria-hidden="true" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono-tabular text-xs font-semibold text-primary">
                        {item.phase}
                      </span>
                      <span className="text-sm font-bold text-foreground">{item.title}</span>
                      <div className="ml-auto flex flex-wrap items-center gap-1.5">
                        {score && (
                          <Badge
                            variant={score.failed === 0 ? 'success' : 'destructive'}
                            className="font-mono-tabular text-[10px]"
                          >
                            {score.passed}/{score.total} {score.failed === 0 ? 'Passed' : 'Failed'}
                          </Badge>
                        )}
                        <Badge
                          variant={item.status === 'active' ? 'success' : 'secondary'}
                          className="text-[10px]"
                        >
                          {item.status === 'active' ? 'Live' : 'Queued'}
                        </Badge>
                        {testable && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-7 gap-1 px-2.5 text-xs"
                            disabled={isRunning}
                            onClick={() => void runPhase(item.phaseNumber as PhaseNumber)}
                            aria-label={`Test ${item.phase}`}
                          >
                            <Play className="size-3" aria-hidden="true" />
                            Test
                          </Button>
                        )}
                      </div>
                    </div>
                    <p className="text-xs leading-relaxed text-muted-foreground">{item.scope}</p>
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
