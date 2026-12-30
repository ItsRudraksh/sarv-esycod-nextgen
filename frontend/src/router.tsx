import type { QueryClient } from "@tanstack/react-query";
import {
  Outlet,
  createRootRouteWithContext,
  createRoute,
  createRouter,
  redirect,
} from "@tanstack/react-router";
import { AppShell } from "./components/AppShell";
import { AuditExplorerPage } from "./features/audit/AuditExplorerPage";
import { currentUserQueryOptions } from "./features/auth/authQueries";
import { LoginPage } from "./features/auth/LoginPage";
import {
  BatchListPage,
  type BatchListSearchParams,
} from "./features/batches/BatchListPage";
import { BatchWorkbenchPage } from "./features/batches/BatchWorkbenchPage";
import { ChecklistsPage } from "./features/checklists/ChecklistsPage";
import { DashboardPage } from "./features/dashboard/DashboardPage";
import { NotFoundPage } from "./features/errors/NotFoundPage";
import { LiveTestRunnerProvider } from "./features/live-tester/LiveTestRunnerContext";
import { LiveTestRunnerHud } from "./features/live-tester/LiveTestRunnerHud";
import { CatalogPage } from "./features/master-data/CatalogPage";
import { ManufacturersPage } from "./features/master-data/ManufacturersPage";
import { ProductsPage } from "./features/master-data/ProductsPage";
import { PrintCenterPage } from "./features/print/PrintCenterPage";
import { ScannerPage } from "./features/scanner/ScannerPage";
import { UsersPage } from "./features/users/UsersPage";
import { PublicVerifyPage } from "./features/verify/PublicVerifyPage";
import { DEBUG_MODE, isPhaseEnabled } from "./lib/runtimeConfig";
import type { BatchStatusCode } from "./lib/types";

export interface RouterContext {
  queryClient: QueryClient;
}

const rootRoute = createRootRouteWithContext<RouterContext>()({
  component: () => (
    <LiveTestRunnerProvider>
      <Outlet />
      {DEBUG_MODE && <LiveTestRunnerHud />}
    </LiveTestRunnerProvider>
  ),
  notFoundComponent: NotFoundPage,
});

const loginRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/login",
  beforeLoad: async ({ context }) => {
    try {
      const user = await context.queryClient.ensureQueryData(
        currentUserQueryOptions,
      );
      if (user) {
        throw redirect({ to: "/" });
      }
    } catch (err) {
      if (err && typeof err === "object" && "to" in err) {
        throw err;
      }
      // Backend unreachable or 401: allow /login to render cleanly
    }
  },
  component: LoginPage,
});

const appLayoutRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: "app-layout",
  beforeLoad: async ({ context }) => {
    const user = await context.queryClient
      .ensureQueryData(currentUserQueryOptions)
      .catch(() => null);

    if (!user) {
      throw redirect({ to: "/login" });
    }

    return { user };
  },
  component: AppShell,
});

const dashboardRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: "/",
  component: DashboardPage,
});

const batchesRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: "/batches",
  beforeLoad: () => {
    if (!isPhaseEnabled(2)) {
      throw redirect({ to: "/" });
    }
  },
  validateSearch: (search: Record<string, unknown>): BatchListSearchParams => {
    const rawStatus = Number(search.status);
    const status =
      rawStatus >= 1 && rawStatus <= 5
        ? (rawStatus as BatchStatusCode)
        : undefined;
    const rawProductId = Number(search.productId);
    const productId =
      Number.isFinite(rawProductId) && rawProductId > 0
        ? rawProductId
        : undefined;
    const q =
      typeof search.q === "string" && search.q.trim().length > 0
        ? search.q
        : undefined;
    return { status, productId, q };
  },
  component: BatchListPage,
});

const batchNewRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: "/batches/new",
  beforeLoad: () => {
    if (!isPhaseEnabled(2)) {
      throw redirect({ to: "/" });
    }
  },
  component: BatchWorkbenchPage,
});

const batchEditRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: "/batches/$batchId/edit",
  beforeLoad: () => {
    if (!isPhaseEnabled(2)) {
      throw redirect({ to: "/" });
    }
  },
  component: BatchWorkbenchPage,
});

const batchPrintRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: "/batches/$batchId/print",
  beforeLoad: () => {
    if (!isPhaseEnabled(3)) {
      throw redirect({ to: "/" });
    }
  },
  component: PrintCenterPage,
});

const batchScanRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: "/batches/$batchId/scan",
  beforeLoad: () => {
    if (!isPhaseEnabled(3)) {
      throw redirect({ to: "/" });
    }
  },
  component: ScannerPage,
});

const publicVerifyRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/verify/$sscc",
  beforeLoad: () => {
    if (!isPhaseEnabled(3)) {
      throw redirect({ to: "/" });
    }
  },
  validateSearch: (search: Record<string, unknown>): { s?: string } => ({
    s: typeof search.s === "string" ? search.s : undefined,
  }),
  component: PublicVerifyPage,
});

const checklistsRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: "/checklists",
  beforeLoad: () => {
    if (!isPhaseEnabled(2)) {
      throw redirect({ to: "/" });
    }
  },
  component: ChecklistsPage,
});

const productsRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: "/products",
  component: ProductsPage,
});

const manufacturersRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: "/manufacturers",
  component: ManufacturersPage,
});

const catalogRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: "/catalog",
  component: CatalogPage,
});

const auditRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: "/audit",
  beforeLoad: ({ context }) => {
    if (!isPhaseEnabled(4)) {
      throw redirect({ to: "/" });
    }
    const role = context.user.groupCode;
    if (role !== "ADMIN" && role !== "MANAGER") {
      throw redirect({ to: "/" });
    }
  },
  component: AuditExplorerPage,
});

const usersRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: "/users",
  beforeLoad: ({ context }) => {
    if (context.user.groupCode !== "ADMIN") {
      throw redirect({ to: "/" });
    }
  },
  component: UsersPage,
});

const routeTree = rootRoute.addChildren([
  loginRoute,
  publicVerifyRoute,
  appLayoutRoute.addChildren([
    dashboardRoute,
    batchesRoute,
    batchNewRoute,
    batchEditRoute,
    batchPrintRoute,
    batchScanRoute,
    checklistsRoute,
    productsRoute,
    manufacturersRoute,
    catalogRoute,
    auditRoute,
    usersRoute,
  ]),
]);

export function createAppRouter(queryClient: QueryClient) {
  return createRouter({
    routeTree,
    context: { queryClient },
    defaultPreload: "intent",
    defaultPreloadStaleTime: 0,
    defaultNotFoundComponent: NotFoundPage,
  });
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof createAppRouter>;
  }
}
