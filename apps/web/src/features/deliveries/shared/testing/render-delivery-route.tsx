import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
  useParams,
  stripSearchParams,
} from "@tanstack/react-router";
import { render, screen } from "@testing-library/react";
import { createContext, useContext } from "react";

import { seedActiveOrganization } from "@/features/organizations/test-utils/active-organization";
import { AppShellProviders } from "@/test/app-shell-providers";

import { DeliveriesPage } from "../../deliveries-page";
import { DeliveryDetailPage } from "../../detail/delivery-detail-page";
import { deliveryDetailSearchSchema } from "../delivery-detail-search";
import { deliveryListSearchSchema } from "../delivery-list-search";
import { seedEmptyAttentionView } from "./attention-view";

const DEFAULT_DETAIL_ENTRY =
  "/deliveries/delivery-1?search=LOAD&page=2&pageSize=25&status=active";

const OrganizationContext = createContext("organization-1");

function useOrganizationId() {
  return useContext(OrganizationContext);
}

function DeliveriesListRoute() {
  return (
    <DeliveriesPage canCreateDeliveries organizationId={useOrganizationId()} />
  );
}

function DeliveryDetailRoute() {
  const { id } = useParams({ strict: false });

  return (
    <DeliveryDetailPage
      canCreateDeliveries
      canManageDocuments
      canShareTracking
      id={String(id)}
      organizationId={useOrganizationId()}
    />
  );
}

/**
 * Mounts the real list and detail routes over a memory history, so tests
 * exercise the same URL state, loaders-free search validation and navigation
 * the app uses.
 *
 * The organization comes from context rather than a prop so a test can switch
 * tenants without rebuilding the router — the same switch the picker performs.
 */
export async function renderDeliveryRoute({
  initialEntry,
  organizationId = "organization-1",
  role,
}: {
  initialEntry?: string;
  organizationId?: string;
  /** The signed-in member's role; owner unless the test narrows it. */
  role?: Parameters<typeof seedActiveOrganization>[1]["role"];
} = {}) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  seedActiveOrganization(queryClient, { id: organizationId, role });

  seedEmptyAttentionView(queryClient, ["organization-1", "organization-2"]);

  const rootRoute = createRootRoute();

  const protectedRoute = createRoute({
    getParentRoute: () => rootRoute,
    id: "_protected",
  });

  const listRoute = createRoute({
    component: DeliveriesListRoute,
    getParentRoute: () => protectedRoute,
    // The trailing slash matches the index route's id in the real route tree,
    // which is what `useSearch({ from })` in the feature resolves against.
    path: "/deliveries/",
    staticData: { crumb: "Deliveries" },
    validateSearch: deliveryListSearchSchema,
  });

  const detailRoute = createRoute({
    component: DeliveryDetailRoute,
    getParentRoute: () => protectedRoute,
    path: "/deliveries/$id",
    staticData: { crumb: "Delivery details" },
    validateSearch: deliveryDetailSearchSchema,
    search: {
      middlewares: [
        stripSearchParams({ activityPage: 1, chat: false, tab: "overview" }),
      ],
    },
  });

  const router = createRouter({
    history: createMemoryHistory({
      initialEntries: [initialEntry ?? DEFAULT_DETAIL_ENTRY],
    }),
    routeTree: rootRoute.addChildren([
      protectedRoute.addChildren([listRoute, detailRoute]),
    ]),
  });

  const tree = (nextOrganizationId: string) => (
    <OrganizationContext.Provider value={nextOrganizationId}>
      <QueryClientProvider client={queryClient}>
        <RouterProvider
          InnerWrap={({ children }) => (
            <AppShellProviders organizationId={nextOrganizationId}>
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
    rerenderOrganization: (nextOrganizationId: string) =>
      rendered.rerender(tree(nextOrganizationId)),
  };
}

/** Opens one of the load page's "More" actions, such as Duplicate load. */
export async function openDeliveryAction(
  user: { click: (element: Element) => Promise<void> },
  name: string
) {
  await user.click(
    await screen.findByRole("button", { name: "More load actions" })
  );

  await user.click(await screen.findByRole("menuitem", { name }));
}

/** Opens one of the load page's tabs, such as Documents. */
export async function openDeliveryTab(
  user: { click: (element: Element) => Promise<void> },
  name: string
) {
  await user.click(
    await screen.findByRole("tab", { name: new RegExp(`^${name}`, "u") })
  );
}
