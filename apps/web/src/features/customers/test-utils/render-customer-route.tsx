import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { render } from "@testing-library/react";
import { createContext, useContext } from "react";

import { seedActiveOrganization } from "@/features/organizations/test-utils/active-organization";
import { AppShellProviders } from "@/test/app-shell-providers";

import { CustomersPage } from "../customers-page";
import { customerListSearchSchema } from "../shared/customer-list-search";

const OrganizationContext = createContext("organization-1");
function CustomersListRoute() {
  return <CustomersPage organizationId={useContext(OrganizationContext)} />;
}

const defaultOptions = {};

export async function renderCustomerRoute({
  initialEntry = "/customers",
  organizationId = "organization-1",
  role,
}: {
  initialEntry?: string;
  organizationId?: string;
  /** The signed-in member's role; owner unless the test narrows it. */
  role?: Parameters<typeof seedActiveOrganization>[1]["role"];
} = defaultOptions) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  seedActiveOrganization(queryClient, { id: organizationId, role });

  const root = createRootRoute();

  const protectedRoute = createRoute({
    getParentRoute: () => root,
    id: "_protected",
  });

  const list = createRoute({
    getParentRoute: () => protectedRoute,
    path: "/customers/",
    validateSearch: customerListSearchSchema,
    component: CustomersListRoute,
  });

  // Where adding a customer lands; its page has tests of its own.
  const detail = createRoute({
    getParentRoute: () => protectedRoute,
    path: "/customers/$customerId",
    component: () => null,
  });

  const router = createRouter({
    history: createMemoryHistory({ initialEntries: [initialEntry] }),
    routeTree: root.addChildren([protectedRoute.addChildren([list, detail])]),
  });

  const tree = (id: string) => (
    <OrganizationContext.Provider value={id}>
      <QueryClientProvider client={queryClient}>
        <RouterProvider
          InnerWrap={({ children }) => (
            <AppShellProviders organizationId={id}>
              {children}
            </AppShellProviders>
          )}
          router={router}
        />
      </QueryClientProvider>
    </OrganizationContext.Provider>
  );

  const rendered = render(tree(organizationId));
  await router.load();

  return {
    queryClient,
    router,
    rerenderOrganization: (id: string) => rendered.rerender(tree(id)),
  };
}
