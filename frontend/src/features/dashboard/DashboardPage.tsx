import { Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowUpRight,
  Building2,
  CheckCircle2,
  Clock,
  FlaskConical,
  Layers,
  Package,
  Scale,
  Tag,
  Users,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import type { DashboardSummary } from '../../lib/types';
import { useCurrentUser } from '../auth/authQueries';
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
  phase: string;
  title: string;
  scope: string;
  status: 'active' | 'queued';
}

const ROADMAP_PHASES: PhaseItem[] = [
  {
    phase: 'Phase 1',
    title: 'Identity, RBAC & Master Data',
    scope: 'Session CSRF auth, 2-layer RBAC, idle lock, manufacturers, catalog & products.',
    status: 'active',
  },
  {
    phase: 'Phase 2',
    title: 'Batch Workflow & 21 CFR Part 11',
    scope: '5-state batch lifecycle, container weight grid, QA checklists & dual e-signatures.',
    status: 'queued',
  },
  {
    phase: 'Phase 3',
    title: 'Ed25519 QR Engine & Print Center',
    scope: '14-field signed QR codes, public /verify portal, PDF & Zebra ZPL audited prints.',
    status: 'queued',
  },
  {
    phase: 'Phase 4',
    title: 'Immutable Audit Trail & Analytics',
    scope: 'Virtualized jOOQ audit explorer over 162k+ rows and command palette.',
    status: 'queued',
  },
  {
    phase: 'Phase 5',
    title: 'Hardening, ETL & Production Go-Live',
    scope: 'Full iPhone Duo visual QA, OWASP audit, legacy migration & Caddy TLS deployment.',
    status: 'queued',
  },
];

export function DashboardPage() {
  const { data: user } = useCurrentUser();
  const { data: summary, isLoading, isError } = useQuery({
    queryKey: dashboardKeys.summary,
    queryFn: () => apiFetch<DashboardSummary>('/api/v1/dashboard/summary'),
  });

  const kpiCards = [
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
    {
      label: 'Batches',
      value: summary?.batches,
      to: undefined,
      icon: FlaskConical,
      note: 'Activates in Phase 2',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="cyan">Phase 1 Active</Badge>
            <span className="font-mono-tabular text-xs text-muted-foreground">
              M/s Sarv Biolabs Private Limited
            </span>
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
            Operations Overview
          </h1>
          <p className="text-sm text-muted-foreground">
            Welcome back{user ? `, ${user.displayName}` : ''}. Monitor master data readiness and
            regulatory control status.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button asChild>
            <Link to="/products">
              <Package className="size-4" />
              Manage Products
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link to="/catalog">
              <Layers className="size-4" />
              Open Catalog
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

      {/* Bento KPI Grid */}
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
              Direct entry points into controlled Phase 1 master data modules.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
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

            <Link
              to="/catalog"
              className="flex min-h-14 items-center justify-between gap-3 rounded-xl border border-border bg-surface px-4 py-3 transition-colors hover:border-primary/40 hover:bg-sarv-cyan-soft/40"
            >
              <div className="min-w-0">
                <p className="text-sm font-bold text-foreground">Reference Catalog</p>
                <p className="truncate text-xs text-muted-foreground">
                  Maintain Categories, Product Types, and Units of Measure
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

        <Card className="@3xl/main:col-span-7">
          <CardHeader>
            <CardTitle>Phase 1–5 Platform Readiness</CardTitle>
            <CardDescription>
              Incremental rollout status across ESYCOD NextGen compliance milestones.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {ROADMAP_PHASES.map((item) => (
              <div
                key={item.phase}
                className="flex items-start gap-3 rounded-xl border border-border bg-surface/60 px-4 py-3"
              >
                <div className="mt-0.5 shrink-0">
                  {item.status === 'active' ? (
                    <CheckCircle2 className="size-4 text-success" aria-hidden="true" />
                  ) : (
                    <Clock className="size-4 text-muted-foreground" aria-hidden="true" />
                  )}
                </div>
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono-tabular text-xs font-semibold text-primary">
                      {item.phase}
                    </span>
                    <span className="text-sm font-bold text-foreground">{item.title}</span>
                    <Badge
                      variant={item.status === 'active' ? 'success' : 'secondary'}
                      className="ml-auto text-[10px]"
                    >
                      {item.status === 'active' ? 'Live' : 'Queued'}
                    </Badge>
                  </div>
                  <p className="text-xs leading-relaxed text-muted-foreground">{item.scope}</p>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
