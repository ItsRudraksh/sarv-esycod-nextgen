import { useEffect, useMemo, useState, type ComponentType } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import {
  Building2,
  ClipboardCheck,
  FlaskConical,
  Layers,
  LayoutDashboard,
  Loader2,
  Package,
  Plus,
  Printer,
  QrCode,
  ScanLine,
  ScrollText,
  Users,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import type { GlobalSearchResponse, UserProfile } from '../../lib/types';
import { Badge } from '../ui/badge';
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from '../ui/command';

export interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  user?: UserProfile | null;
}

interface QuickActionItem {
  id: string;
  label: string;
  keywords: string;
  to:
    | '/'
    | '/batches'
    | '/batches/new'
    | '/checklists'
    | '/products'
    | '/manufacturers'
    | '/catalog'
    | '/audit'
    | '/users';
  shortcut?: string;
  icon: ComponentType<{ className?: string }>;
  roles?: string[];
}

const QUICK_ACTIONS: QuickActionItem[] = [
  {
    id: 'nav-dashboard',
    label: 'Dashboard Overview',
    keywords: 'home overview kpi bento analytics metrics',
    to: '/',
    shortcut: 'G D',
    icon: LayoutDashboard,
  },
  {
    id: 'nav-batches',
    label: 'Batch Manufacturing & QA Queue',
    keywords: 'batches production qa approve print scan',
    to: '/batches',
    shortcut: 'G B',
    icon: FlaskConical,
  },
  {
    id: 'nav-batch-new',
    label: 'Create New Production Batch',
    keywords: 'new batch create workbench containers weights',
    to: '/batches/new',
    shortcut: 'N B',
    icon: Plus,
  },
  {
    id: 'nav-checklists',
    label: 'QA Checklist Templates',
    keywords: 'checklists gmp inspection templates',
    to: '/checklists',
    icon: ClipboardCheck,
  },
  {
    id: 'nav-products',
    label: 'Product Master & UPICs',
    keywords: 'products upic formulations api',
    to: '/products',
    icon: Package,
  },
  {
    id: 'nav-manufacturers',
    label: 'Manufacturers & GMP Sites',
    keywords: 'manufacturers sites license gst',
    to: '/manufacturers',
    icon: Building2,
  },
  {
    id: 'nav-catalog',
    label: 'Catalog (Categories, Types & UOMs)',
    keywords: 'catalog uom categories product types',
    to: '/catalog',
    icon: Layers,
  },
  {
    id: 'nav-audit',
    label: 'Immutable Audit Trail Explorer',
    keywords: 'audit trail logs 21 cfr part 11 diff csv compliance',
    to: '/audit',
    shortcut: 'G A',
    icon: ScrollText,
    roles: ['ADMIN', 'MANAGER'],
  },
  {
    id: 'nav-users',
    label: 'Users & 2-Layer RBAC',
    keywords: 'users rbac permissions unlock accounts admin',
    to: '/users',
    icon: Users,
    roles: ['ADMIN'],
  },
];

export function CommandPalette({
  open,
  onOpenChange,
  user,
}: CommandPaletteProps) {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');

  // Global Ctrl+K / Cmd+K shortcut
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        onOpenChange(!open);
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onOpenChange]);

  // Reset search input when closing
  useEffect(() => {
    if (!open) {
      setQuery('');
      setDebouncedQuery('');
    }
  }, [open]);

  // 200ms debounce for live server search
  useEffect(() => {
    const trimmed = query.trim();
    const timer = window.setTimeout(() => {
      setDebouncedQuery(trimmed);
    }, 200);
    return () => window.clearTimeout(timer);
  }, [query]);

  const searchEnabled = open && debouncedQuery.length >= 2;

  const searchQuery = useQuery({
    queryKey: ['global-search', debouncedQuery],
    queryFn: () =>
      apiFetch<GlobalSearchResponse>(
        `/api/v1/search?q=${encodeURIComponent(debouncedQuery)}`,
      ),
    enabled: searchEnabled,
    staleTime: 15_000,
  });

  const visibleQuickActions = useMemo(() => {
    const q = query.trim().toLowerCase();
    return QUICK_ACTIONS.filter((item) => {
      if (item.roles && (!user || !item.roles.includes(user.groupCode))) {
        return false;
      }
      if (!q) return true;
      return (
        item.label.toLowerCase().includes(q) ||
        item.keywords.toLowerCase().includes(q) ||
        item.to.toLowerCase().includes(q)
      );
    });
  }, [query, user]);

  function runNavigation(action: () => Promise<void> | void) {
    onOpenChange(false);
    void action();
  }

  const results = searchQuery.data;
  const hasServerResults = Boolean(
    results &&
      ((results.batches?.length ?? 0) > 0 ||
        (results.containers?.length ?? 0) > 0 ||
        (results.products?.length ?? 0) > 0 ||
        (results.manufacturers?.length ?? 0) > 0),
  );

  return (
    <CommandDialog
      open={open}
      onOpenChange={onOpenChange}
      shouldFilter={false}
      title="ESYCOD Global Command Palette"
      description="Search batches, container SSCCs, products, manufacturers, or navigate quickly."
    >
      <CommandInput
        value={query}
        onValueChange={setQuery}
        placeholder="Search batch no., SSCC, UPIC, product, or jump to module…"
        aria-label="Global command search"
      />
      <CommandList>
        {searchEnabled && searchQuery.isFetching && (
          <div className="flex items-center gap-2 px-4 py-3 text-xs text-muted-foreground">
            <Loader2 className="size-3.5 animate-spin text-primary" aria-hidden="true" />
            <span>Searching live records for &ldquo;{debouncedQuery}&rdquo;…</span>
          </div>
        )}

        {!searchQuery.isFetching &&
          visibleQuickActions.length === 0 &&
          (!searchEnabled || !hasServerResults) && (
            <CommandEmpty>
              No matching commands or records found
              {debouncedQuery ? ` for "${debouncedQuery}"` : ''}.
            </CommandEmpty>
          )}

        {/* Live Server Results: Batches */}
        {results && results.batches && results.batches.length > 0 && (
          <CommandGroup heading={`Batches (${results.batches.length})`}>
            {results.batches.map((item) => {
              const isPrintable = item.status === 3 || item.status === 4;
              const batchIdStr = String(item.batchId ?? item.id);
              return (
                <div key={`batch-wrap-${item.id}`} className="space-y-0.5">
                  <CommandItem
                    value={`batch-${item.id}-${item.code}`}
                    onSelect={() =>
                      runNavigation(() =>
                        navigate({
                          to: '/batches',
                          search: { q: item.code || item.title },
                        }),
                      )
                    }
                  >
                    <FlaskConical className="shrink-0 text-primary" aria-hidden="true" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono-tabular truncate font-bold text-foreground">
                          {item.title}
                        </span>
                        {item.statusLabel && (
                          <Badge variant="outline" className="px-1.5 py-0 text-[10px]">
                            {item.statusLabel}
                          </Badge>
                        )}
                      </div>
                      <p className="truncate text-xs text-muted-foreground">
                        {item.subtitle}
                      </p>
                    </div>
                    <CommandShortcut>Open</CommandShortcut>
                  </CommandItem>

                  {isPrintable && (
                    <div className="flex flex-wrap gap-1.5 pb-1 pl-9 pr-2">
                      <button
                        type="button"
                        onClick={() =>
                          runNavigation(() =>
                            navigate({
                              to: '/batches/$batchId/print',
                              params: { batchId: batchIdStr },
                            }),
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-md border border-primary/25 bg-sarv-cyan-soft/50 px-2 py-1 text-[11px] font-semibold text-primary transition-colors hover:bg-sarv-cyan-soft"
                      >
                        <Printer className="size-3" aria-hidden="true" />
                        Print Center
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          runNavigation(() =>
                            navigate({
                              to: '/batches/$batchId/scan',
                              params: { batchId: batchIdStr },
                            }),
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-md border border-border bg-surface px-2 py-1 text-[11px] font-semibold text-foreground transition-colors hover:border-primary/40 hover:text-primary"
                      >
                        <ScanLine className="size-3" aria-hidden="true" />
                        QR Scanner
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </CommandGroup>
        )}

        {/* Live Server Results: Containers / SSCCs */}
        {results && results.containers && results.containers.length > 0 && (
          <>
            <CommandSeparator />
            <CommandGroup heading={`Containers & SSCCs (${results.containers.length})`}>
              {results.containers.map((item) => (
                <CommandItem
                  key={`container-${item.id}`}
                  value={`container-${item.id}-${item.code}`}
                  onSelect={() =>
                    runNavigation(() => {
                      if (item.batchId) {
                        return navigate({
                          to: '/batches/$batchId/print',
                          params: { batchId: String(item.batchId) },
                        });
                      }
                      return navigate({
                        to: '/batches',
                        search: { q: item.code || item.title },
                      });
                    })
                  }
                >
                  <QrCode className="shrink-0 text-primary" aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    <p className="font-mono-tabular truncate text-xs font-bold text-foreground">
                      {item.title}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">{item.subtitle}</p>
                  </div>
                  <CommandShortcut>SSCC</CommandShortcut>
                </CommandItem>
              ))}
            </CommandGroup>
          </>
        )}

        {/* Live Server Results: Products */}
        {results && results.products && results.products.length > 0 && (
          <>
            <CommandSeparator />
            <CommandGroup heading={`Products (${results.products.length})`}>
              {results.products.map((item) => (
                <CommandItem
                  key={`product-${item.id}`}
                  value={`product-${item.id}-${item.code}`}
                  onSelect={() => runNavigation(() => navigate({ to: '/products' }))}
                >
                  <Package className="shrink-0 text-primary" aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-foreground">{item.title}</p>
                    <p className="font-mono-tabular truncate text-xs text-muted-foreground">
                      {item.subtitle}
                    </p>
                  </div>
                  <CommandShortcut>{item.code}</CommandShortcut>
                </CommandItem>
              ))}
            </CommandGroup>
          </>
        )}

        {/* Live Server Results: Manufacturers */}
        {results && results.manufacturers && results.manufacturers.length > 0 && (
          <>
            <CommandSeparator />
            <CommandGroup heading={`Manufacturers (${results.manufacturers.length})`}>
              {results.manufacturers.map((item) => (
                <CommandItem
                  key={`mfg-${item.id}`}
                  value={`mfg-${item.id}-${item.code}`}
                  onSelect={() => runNavigation(() => navigate({ to: '/manufacturers' }))}
                >
                  <Building2 className="shrink-0 text-primary" aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-foreground">{item.title}</p>
                    <p className="truncate text-xs text-muted-foreground">{item.subtitle}</p>
                  </div>
                  <CommandShortcut>{item.code}</CommandShortcut>
                </CommandItem>
              ))}
            </CommandGroup>
          </>
        )}

        {hasServerResults && visibleQuickActions.length > 0 && <CommandSeparator />}

        {/* Instant Client-Side Quick Actions & Navigation */}
        {visibleQuickActions.length > 0 && (
          <CommandGroup heading="Quick Actions & Navigation">
            {visibleQuickActions.map((item) => {
              const Icon = item.icon;
              return (
                <CommandItem
                  key={item.id}
                  value={item.id}
                  onSelect={() => runNavigation(() => navigate({ to: item.to }))}
                >
                  <Icon className="shrink-0 text-muted-foreground" aria-hidden="true" />
                  <span className="truncate font-medium">{item.label}</span>
                  {item.shortcut && <CommandShortcut>{item.shortcut}</CommandShortcut>}
                </CommandItem>
              );
            })}
          </CommandGroup>
        )}
      </CommandList>

      <div className="flex items-center justify-between border-t border-border bg-surface px-3.5 py-2 text-[11px] text-muted-foreground">
        <span>Type 2+ characters to search live records</span>
        <span className="font-mono-tabular">ESC to close</span>
      </div>
    </CommandDialog>
  );
}
