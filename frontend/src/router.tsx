import type { QueryClient } from "@tanstack/react-query";
import {
  Outlet,
  createRootRouteWithContext,
  createRoute,
  createRouter,
  redirect,
} from "@tanstack/react-router";
import { AppShell } from "./components/AppShell";
import { currentUserQueryOptions } from "./features/auth/authQueries";
import { LoginPage } from "./features/auth/LoginPage";
import { DashboardPage } from "./features/dashboard/DashboardPage";
import { CatalogPage } from "./features/master-data/CatalogPage";
import { ManufacturersPage } from "./features/master-data/ManufacturersPage";
import { ProductsPage } from "./features/master-data/ProductsPage";
import { UsersPage } from "./features/users/UsersPage";

export interface RouterContext {
  queryClient: QueryClient;
}

const rootRoute = createRootRouteWithContext<RouterContext>()({
  component: () => <Outlet />,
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
  appLayoutRoute.addChildren([
    dashboardRoute,
    productsRoute,
    manufacturersRoute,
    catalogRoute,
    usersRoute,
  ]),
]);

export function createAppRouter(queryClient: QueryClient) {
  return createRouter({
    routeTree,
    context: { queryClient },
    defaultPreload: "intent",
    defaultPreloadStaleTime: 0,
  });
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof createAppRouter>;
  }
}
