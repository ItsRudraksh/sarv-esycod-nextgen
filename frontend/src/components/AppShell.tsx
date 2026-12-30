import { useState, type ComponentType } from "react";
import { Link, Outlet, useNavigate, useRouterState } from "@tanstack/react-router";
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
} from "lucide-react";
import { toast } from "sonner";
import { isPhaseEnabled, type AppPhase } from "../lib/runtimeConfig";
import { cn } from "../lib/utils";
import { useCurrentUser, useLogout } from "../features/auth/authQueries";
import { IdleLockModal } from "../features/auth/IdleLockModal";
import { CommandPalette } from "./command/CommandPalette";
import { ThemeToggle } from "./ThemeToggle";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "./ui/sheet";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "./ui/tooltip";

interface NavItem {
  to:
    | "/"
    | "/batches"
    | "/checklists"
    | "/products"
    | "/manufacturers"
    | "/catalog"
    | "/audit"
    | "/users";
  label: string;
  icon: ComponentType<{ className?: string }>;
  minPhase: AppPhase;
  roles?: string[];
}

const NAV_ITEMS: NavItem[] = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard, minPhase: 1 },
  { to: "/batches", label: "Batches", icon: FlaskConical, minPhase: 2 },
  { to: "/checklists", label: "QA Checklists", icon: ClipboardCheck, minPhase: 2 },
  { to: "/products", label: "Products", icon: Package, minPhase: 1 },
  { to: "/manufacturers", label: "Manufacturers", icon: Building2, minPhase: 1 },
  { to: "/catalog", label: "Catalog", icon: Layers, minPhase: 1 },
  { to: "/audit", label: "Audit Trail", icon: ScrollText, minPhase: 4, roles: ["ADMIN", "MANAGER"] },
  { to: "/users", label: "Users & Access", icon: Users, minPhase: 1, roles: ["ADMIN"] },
];

export function AppShell() {
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const { data: user } = useCurrentUser();
  const logoutMutation = useLogout();

  const [desktopCollapsed, setDesktopCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);

  const globalSearchEnabled = isPhaseEnabled(4);
  const visibleNavItems = NAV_ITEMS.filter(
    (item) =>
      isPhaseEnabled(item.minPhase) &&
      (!item.roles || (user?.groupCode ? item.roles.includes(user.groupCode) : false)),
  );

  function isActivePath(target: NavItem["to"]): boolean {
    if (target === "/") return pathname === "/";
    return pathname === target || pathname.startsWith(`${target}/`);
  }

  async function handleLogout() {
    try {
      await logoutMutation.mutateAsync();
      toast.success("Signed out");
    } finally {
      setMobileMenuOpen(false);
      await navigate({ to: "/login" });
    }
  }

  return (
    <div className="flex min-h-dvh w-full flex-col bg-surface text-foreground sm:flex-row">
      {/* Mobile Top Sticky Header (< 640px) */}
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
              <SheetHeader className="border-b border-border">
                <div className="flex items-center gap-2.5">
                  <div className="flex size-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                    <FlaskConical className="size-4" aria-hidden="true" />
                  </div>
                  <div>
                    <SheetTitle>ESYCOD</SheetTitle>
                    <SheetDescription>Sarv Biolabs</SheetDescription>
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
                        "relative flex min-h-11 items-center gap-3 rounded-lg px-3.5 text-sm font-semibold transition-colors",
                        active
                          ? "bg-sarv-cyan-soft text-primary"
                          : "text-muted-foreground hover:bg-surface-subtle hover:text-foreground",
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

        <div className="flex shrink-0 items-center gap-1">
          {globalSearchEnabled && (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  size="icon-sm"
                  onClick={() => setCommandOpen(true)}
                  aria-label="Open quick search"
                  data-testid="mobile-search-trigger"
                >
                  <Search className="size-4" aria-hidden="true" />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom">Quick search (Ctrl+K)</TooltipContent>
            </Tooltip>
          )}
          <ThemeToggle />
          {user && (
            <Badge variant="cyan" className="max-w-24 truncate">
              {user.groupName}
            </Badge>
          )}
        </div>
      </header>

      {/* Tablet Icon Rail (640px-1023px) & Desktop Collapsible Sidebar (>= 1024px) */}
      <aside
        aria-label="Primary sidebar"
        className={cn(
          "sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-border bg-background transition-[width] duration-200 sm:flex",
          "w-16",
          desktopCollapsed ? "lg:w-16" : "lg:w-64",
        )}
      >
        {/* Brand Header */}
        <div className="flex h-16 items-center justify-between border-b border-border px-3">
          <Link
            to="/"
            className={cn(
              "flex min-h-11 items-center gap-2.5 overflow-hidden",
              desktopCollapsed ? "lg:justify-center" : "lg:px-1",
            )}
          >
            <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <FlaskConical className="size-4" aria-hidden="true" />
            </div>
            <div
              className={cn(
                "hidden min-w-0",
                desktopCollapsed ? "lg:hidden" : "lg:block",
              )}
            >
              <p className="truncate text-sm font-extrabold tracking-tight text-foreground">
                ESYCOD
              </p>
              <p className="truncate text-[11px] font-medium text-muted-foreground">
                Sarv Biolabs
              </p>
            </div>
          </Link>

          <div
            className={cn(
              "hidden items-center gap-0.5 lg:flex",
              desktopCollapsed && "lg:hidden",
            )}
          >
            <ThemeToggle />
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => setDesktopCollapsed((prev) => !prev)}
                  aria-label="Collapse sidebar"
                >
                  <PanelLeftClose className="size-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="right">Collapse sidebar</TooltipContent>
            </Tooltip>
          </div>
        </div>

        {/* Expand + Theme controls when collapsed on desktop or tablet rail */}
        <div
          className={cn(
            "flex flex-col items-center gap-1 border-b border-border py-2",
            !desktopCollapsed && "lg:hidden",
          )}
        >
          {desktopCollapsed && (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => setDesktopCollapsed(false)}
                  aria-label="Expand sidebar"
                  className="hidden lg:inline-flex"
                >
                  <PanelLeftOpen className="size-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="right">Expand sidebar</TooltipContent>
            </Tooltip>
          )}
          <ThemeToggle />
        </div>

        {/* Global Search Trigger (Ctrl+K — Phase 4+) */}
        {globalSearchEnabled && (
        <div className="border-b border-border p-2">
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={() => setCommandOpen(true)}
                aria-label="Open quick search (Ctrl+K)"
                data-testid="sidebar-search-trigger"
                className={cn(
                  "flex min-h-10 w-full items-center justify-center rounded-lg border border-border bg-surface text-xs font-medium text-muted-foreground transition-colors hover:border-primary/40 hover:bg-sarv-cyan-soft/40 hover:text-foreground",
                  !desktopCollapsed && "lg:justify-between lg:px-3",
                )}
              >
                <span className="flex items-center gap-2">
                  <Search className="size-4 shrink-0 text-primary" aria-hidden="true" />
                  <span
                    className={cn(
                      "hidden truncate",
                      desktopCollapsed ? "lg:hidden" : "lg:inline",
                    )}
                  >
                    Quick search…
                  </span>
                </span>
                <kbd
                  className={cn(
                    "hidden rounded border border-border bg-background px-1.5 py-0.5 font-mono-tabular text-[10px] font-semibold text-muted-foreground",
                    desktopCollapsed ? "lg:hidden" : "lg:inline-flex",
                  )}
                >
                  Ctrl+K
                </kbd>
              </button>
            </TooltipTrigger>
            <TooltipContent side="right">
              Search batches, containers, or jump to any page (Ctrl+K)
            </TooltipContent>
          </Tooltip>
        </div>
        )}

        {/* Navigation Links */}
        <nav aria-label="Main navigation" className="flex-1 space-y-1 overflow-y-auto p-2">
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            const active = isActivePath(item.to);
            const linkEl = (
              <Link
                key={item.to}
                to={item.to}
                aria-label={item.label}
                className={cn(
                  "relative flex min-h-11 items-center justify-center rounded-lg text-sm font-semibold transition-colors",
                  !desktopCollapsed && "lg:justify-start lg:gap-3 lg:px-3",
                  active
                    ? "bg-sarv-cyan-soft text-primary"
                    : "text-muted-foreground hover:bg-surface-subtle hover:text-foreground",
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
                    "hidden truncate",
                    desktopCollapsed ? "lg:hidden" : "lg:inline",
                  )}
                >
                  {item.label}
                </span>
              </Link>
            );

            return (
              <Tooltip key={item.to}>
                <TooltipTrigger asChild>{linkEl}</TooltipTrigger>
                <TooltipContent
                  side="right"
                  className={cn(!desktopCollapsed && "lg:hidden")}
                >
                  {item.label}
                </TooltipContent>
              </Tooltip>
            );
          })}
        </nav>

        {/* User Footer */}
        {user && (
          <div className="border-t border-border p-2">
            <div
              className={cn(
                "mb-2 hidden rounded-lg border border-border bg-surface p-2.5",
                desktopCollapsed ? "lg:hidden" : "lg:block",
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

            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={handleLogout}
                  disabled={logoutMutation.isPending}
                  aria-label="Sign out"
                  className={cn(
                    "flex min-h-11 w-full items-center justify-center rounded-lg text-sm font-semibold text-muted-foreground transition-colors hover:bg-destructive-soft hover:text-destructive",
                    !desktopCollapsed && "lg:justify-start lg:gap-2.5 lg:px-3",
                  )}
                >
                  <LogOut className="size-4 shrink-0" />
                  <span
                    className={cn(
                      "hidden",
                      desktopCollapsed ? "lg:hidden" : "lg:inline",
                    )}
                  >
                    Sign out
                  </span>
                </button>
              </TooltipTrigger>
              <TooltipContent
                side="right"
                className={cn(!desktopCollapsed && "lg:hidden")}
              >
                Sign out
              </TooltipContent>
            </Tooltip>
          </div>
        )}
      </aside>

      {/* Main Content Container */}
      <main className="@container/main min-w-0 flex-1 overflow-x-hidden safe-area-bottom">
        <div className="mx-auto w-full max-w-7xl px-4 py-5 sm:px-6 lg:px-8 lg:py-7">
          <Outlet />
        </div>
      </main>

      {globalSearchEnabled && <CommandPalette open={commandOpen} onOpenChange={setCommandOpen} user={user} />}
      {user && <IdleLockModal user={user} />}
    </div>
  );
}
