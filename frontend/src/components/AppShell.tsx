import { useState, type ComponentType } from 'react';
import { Link, Outlet, useNavigate, useRouterState } from '@tanstack/react-router';
import {
  Building2,
  ClipboardCheck,
  FlaskConical,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  ScrollText,
  Search,
  Users,
} from 'lucide-react';
import { Toaster, toast } from 'sonner';
import { cn } from '../lib/utils';
import { useCurrentUser, useLogout } from '../features/auth/authQueries';
import { IdleLockModal } from '../features/auth/IdleLockModal';
import { CommandPalette } from './command/CommandPalette';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from './ui/sheet';

interface NavItem {
  to:
    | '/'
    | '/batches'
    | '/checklists'
    | '/products'
    | '/manufacturers'
    | '/catalog'
    | '/audit'
    | '/users';
  label: string;
  icon: ComponentType<{ className?: string }>;
  roles?: string[];
}

const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/batches', label: 'Batches', icon: FlaskConical },
  { to: '/checklists', label: 'QA Checklists', icon: ClipboardCheck },
  { to: '/products', label: 'Products', icon: Package },
  { to: '/manufacturers', label: 'Manufacturers', icon: Building2 },
  { to: '/catalog', label: 'Catalog', icon: Layers },
  { to: '/audit', label: 'Audit Trail', icon: ScrollText, roles: ['ADMIN', 'MANAGER'] },
  { to: '/users', label: 'Users & RBAC', icon: Users, roles: ['ADMIN'] },
];

export function AppShell() {
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const { data: user } = useCurrentUser();
  const logoutMutation = useLogout();

  const [desktopCollapsed, setDesktopCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);

  const visibleNavItems = NAV_ITEMS.filter(
    (item) => !item.roles || (user?.groupCode ? item.roles.includes(user.groupCode) : false),
  );

  function isActivePath(target: NavItem['to']): boolean {
    if (target === '/') return pathname === '/';
    return pathname === target || pathname.startsWith(`${target}/`);
  }

  async function handleLogout() {
    try {
      await logoutMutation.mutateAsync();
      toast.success('Signed out cleanly');
    } finally {
      setMobileMenuOpen(false);
      await navigate({ to: '/login' });
    }
  }

  return (
    <div className="flex min-h-dvh w-full flex-col bg-surface text-foreground sm:flex-row">
      {/* Mobile Top Sticky Header (< 640px, including iPhone Duo 382px / 385px) */}
      <header className="sticky top-0 z-30 flex min-h-14 items-center justify-between gap-2 border-b border-border bg-background/95 px-3 backdrop-blur-xs safe-area-top sm:hidden">
        <div className="flex min-w-0 items-center gap-2">
          <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
            <SheetTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Open navigation menu"
                className="-ml-1 shrink-0"
              >
                <Menu className="size-5" />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="p-0">
              <SheetHeader>
                <div className="flex items-center gap-2.5">
                  <div className="flex size-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                    <FlaskConical className="size-4" aria-hidden="true" />
                  </div>
                  <div>
                    <SheetTitle>ESYCOD NextGen</SheetTitle>
                    <SheetDescription>Sarv Biolabs Clinical Suite</SheetDescription>
                  </div>
                </div>
              </SheetHeader>

              <nav aria-label="Mobile navigation" className="flex-1 space-y-1 p-3">
                {visibleNavItems.map((item) => {
                  const Icon = item.icon;
                  const active = isActivePath(item.to);
                  return (
                    <Link
                      key={item.to}
                      to={item.to}
                      onClick={() => setMobileMenuOpen(false)}
                      className={cn(
                        'relative flex min-h-11 items-center gap-3 rounded-lg px-3.5 text-sm font-semibold transition-colors',
                        active
                          ? 'bg-sarv-cyan-soft text-primary'
                          : 'text-muted-foreground hover:bg-surface-subtle hover:text-foreground',
                      )}
                    >
                      {active && (
                        <span
                          className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-sarv-cyan"
                          aria-hidden="true"
                        />
                      )}
                      <Icon className="size-4 shrink-0" />
                      <span>{item.label}</span>
                    </Link>
                  );
                })}
              </nav>

              {user && (
                <div className="border-t border-border p-4">
                  <div className="mb-3 space-y-1">
                    <p className="truncate text-sm font-bold text-foreground">
                      {user.displayName}
                    </p>
                    <p className="truncate font-mono-tabular text-xs text-muted-foreground">
                      {user.email}
                    </p>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      <Badge variant="cyan">{user.groupName}</Badge>
                      {user.departmentName && (
                        <Badge variant="secondary">{user.departmentName}</Badge>
                      )}
                    </div>
                  </div>
                  <Button
                    variant="outline"
                    className="w-full justify-center"
                    onClick={handleLogout}
                    disabled={logoutMutation.isPending}
                  >
                    <LogOut className="size-4" />
                    Sign out
                  </Button>
                </div>
              )}
            </SheetContent>
          </Sheet>

          <Link to="/" className="flex min-w-0 items-center gap-2">
            <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <FlaskConical className="size-4" aria-hidden="true" />
            </div>
            <span className="truncate text-sm font-extrabold tracking-tight text-foreground">
              ESYCOD
            </span>
          </Link>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={() => setCommandOpen(true)}
            aria-label="Open global search"
            data-testid="mobile-search-trigger"
            className="size-9 border-border bg-surface text-muted-foreground hover:text-foreground"
          >
            <Search className="size-4" aria-hidden="true" />
          </Button>
          {user && (
            <Badge variant="cyan" className="max-w-28 truncate">
              {user.groupName}
            </Badge>
          )}
        </div>
      </header>

      {/* Tablet Compact Icon Rail (640px–1023px, 64px) & Desktop Collapsible Sidebar (>= 1024px) */}
      <aside
        aria-label="Primary sidebar"
        className={cn(
          'sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-border bg-background transition-[width] duration-200 sm:flex',
          'w-16',
          desktopCollapsed ? 'lg:w-16' : 'lg:w-64',
        )}
      >
        {/* Brand Header */}
        <div className="flex h-16 items-center justify-between border-b border-border px-3">
          <Link
            to="/"
            className={cn(
              'flex min-h-11 items-center gap-2.5 overflow-hidden',
              desktopCollapsed ? 'lg:justify-center' : 'lg:px-1',
            )}
            title="ESYCOD NextGen — Sarv Biolabs"
          >
            <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <FlaskConical className="size-4" aria-hidden="true" />
            </div>
            <div
              className={cn(
                'hidden min-w-0',
                desktopCollapsed ? 'lg:hidden' : 'lg:block',
              )}
            >
              <p className="truncate text-sm font-extrabold tracking-tight text-foreground">
                ESYCOD NextGen
              </p>
              <p className="truncate text-[11px] font-medium text-muted-foreground">
                Sarv Biolabs
              </p>
            </div>
          </Link>

          <button
            type="button"
            onClick={() => setDesktopCollapsed((prev) => !prev)}
            className={cn(
              'hidden size-11 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-surface-subtle hover:text-foreground lg:inline-flex',
              desktopCollapsed && 'lg:hidden',
            )}
            aria-label="Collapse sidebar"
            title="Collapse sidebar"
          >
            <PanelLeftClose className="size-4" />
          </button>
        </div>

        {/* Expand button when collapsed on desktop */}
        {desktopCollapsed && (
          <div className="hidden justify-center border-b border-border py-2 lg:flex">
            <button
              type="button"
              onClick={() => setDesktopCollapsed(false)}
              className="inline-flex size-11 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-surface-subtle hover:text-foreground"
              aria-label="Expand sidebar"
              title="Expand sidebar"
            >
              <PanelLeftOpen className="size-4" />
            </button>
          </div>
        )}

        {/* Global Search Trigger (Ctrl+K) */}
        <div className="border-b border-border p-2">
          <button
            type="button"
            onClick={() => setCommandOpen(true)}
            title="Search batches, SSCCs & actions (Ctrl+K)"
            aria-label="Open global search (Ctrl+K)"
            data-testid="sidebar-search-trigger"
            className={cn(
              'flex min-h-10 w-full items-center justify-center rounded-lg border border-border bg-surface text-xs font-medium text-muted-foreground transition-colors hover:border-primary/40 hover:bg-sarv-cyan-soft/40 hover:text-foreground',
              !desktopCollapsed && 'lg:justify-between lg:px-3',
            )}
          >
            <span className="flex items-center gap-2">
              <Search className="size-4 shrink-0 text-primary" aria-hidden="true" />
              <span
                className={cn(
                  'hidden truncate',
                  desktopCollapsed ? 'lg:hidden' : 'lg:inline',
                )}
              >
                Search…
              </span>
            </span>
            <kbd
              className={cn(
                'hidden rounded border border-border bg-background px-1.5 py-0.5 font-mono-tabular text-[10px] font-semibold text-muted-foreground',
                desktopCollapsed ? 'lg:hidden' : 'lg:inline-flex',
              )}
            >
              Ctrl+K
            </kbd>
          </button>
        </div>

        {/* Navigation Links */}
        <nav aria-label="Main navigation" className="flex-1 space-y-1 overflow-y-auto p-2">
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            const active = isActivePath(item.to);
            return (
              <Link
                key={item.to}
                to={item.to}
                title={item.label}
                aria-label={item.label}
                className={cn(
                  'relative flex min-h-11 items-center justify-center rounded-lg text-sm font-semibold transition-colors',
                  !desktopCollapsed && 'lg:justify-start lg:gap-3 lg:px-3',
                  active
                    ? 'bg-sarv-cyan-soft text-primary'
                    : 'text-muted-foreground hover:bg-surface-subtle hover:text-foreground',
                )}
              >
                {active && (
                  <span
                    className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-sarv-cyan"
                    aria-hidden="true"
                  />
                )}
                <Icon className="size-5 shrink-0" />
                <span
                  className={cn(
                    'hidden truncate',
                    desktopCollapsed ? 'lg:hidden' : 'lg:inline',
                  )}
                >
                  {item.label}
                </span>
              </Link>
            );
          })}
        </nav>

        {/* User Footer */}
        {user && (
          <div className="border-t border-border p-2">
            <div
              className={cn(
                'mb-2 hidden rounded-lg border border-border bg-surface p-2.5',
                desktopCollapsed ? 'lg:hidden' : 'lg:block',
              )}
            >
              <p className="truncate text-xs font-bold text-foreground">{user.displayName}</p>
              <div className="mt-1.5 flex flex-wrap gap-1">
                <Badge variant="cyan" className="px-1.5 py-0 text-[10px]">
                  {user.groupName}
                </Badge>
                {user.departmentName && (
                  <Badge variant="secondary" className="px-1.5 py-0 text-[10px]">
                    {user.departmentName}
                  </Badge>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={handleLogout}
              disabled={logoutMutation.isPending}
              title="Sign out"
              aria-label="Sign out"
              className={cn(
                'flex min-h-11 w-full items-center justify-center rounded-lg text-sm font-semibold text-muted-foreground transition-colors hover:bg-destructive-soft hover:text-destructive',
                !desktopCollapsed && 'lg:justify-start lg:gap-2.5 lg:px-3',
              )}
            >
              <LogOut className="size-4 shrink-0" />
              <span
                className={cn(
                  'hidden',
                  desktopCollapsed ? 'lg:hidden' : 'lg:inline',
                )}
              >
                Sign out
              </span>
            </button>
          </div>
        )}
      </aside>

      {/* Main Content Container */}
      <main className="@container/main min-w-0 flex-1 safe-area-bottom">
        <div className="mx-auto w-full max-w-7xl px-4 py-5 sm:px-6 lg:px-8 lg:py-7">
          <Outlet />
        </div>
      </main>

      <CommandPalette open={commandOpen} onOpenChange={setCommandOpen} user={user} />
      {user && <IdleLockModal user={user} />}
      <Toaster position="top-right" richColors closeButton />
    </div>
  );
}
