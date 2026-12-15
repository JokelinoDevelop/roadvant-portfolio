import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { render } from "@testing-library/react";

import { seedActiveOrganization } from "@/features/organizations/test-utils/active-organization";
import { AppShellProviders } from "@/test/app-shell-providers";

import { CarriersPage } from "../carriers-page";
import { carrierListSearchSchema } from "../shared/carrier-list-search";

const ORGANIZATION_ID = "organization-1";

function CarriersListRoute() {
  return <CarriersPage organizationId={ORGANIZATION_ID} />;
}

/** Mounts the real carrier directory over a memory history. */
export async function renderCarrierRoute(initialEntry = "/carriers") {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  seedActiveOrganization(queryClient, { id: ORGANIZATION_ID });

  const root = createRootRoute();

  const protectedRoute = createRoute({
    getParentRoute: () => root,
    id: "_protected",
  });

  const list = createRoute({
    getParentRoute: () => protectedRoute,
    path: "/carriers/",
    validateSearch: carrierListSearchSchema,
    component: CarriersListRoute,
  });

  // Where adding a carrier lands; its page has tests of its own.
  const detail = createRoute({
    getParentRoute: () => protectedRoute,
    path: "/carriers/$carrierId",
    component: () => null,
  });

  const router = createRouter({
    history: createMemoryHistory({ initialEntries: [initialEntry] }),
    routeTree: root.addChildren([protectedRoute.addChildren([list, detail])]),
  });

  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider
        InnerWrap={({ children }) => (
          <AppShellProviders organizationId={ORGANIZATION_ID}>
            {children}
          </AppShellProviders>
        )}
        router={router}
      />
    </QueryClientProvider>
  );

  await router.load();

  return { queryClient, router };
}
