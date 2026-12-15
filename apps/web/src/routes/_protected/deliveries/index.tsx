import { createFileRoute, stripSearchParams } from "@tanstack/react-router";

import { customersQueries } from "@/features/customers/customers.queries";
import { DeliveriesPage } from "@/features/deliveries/deliveries-page";
import { deliveriesQueries } from "@/features/deliveries/deliveries.queries";
import { mapBoardView } from "@/features/deliveries/dispatch/dispatch-tabs";
import { messagesQueries } from "@/features/deliveries/messages/messages.queries";
import { deliveryListSearchSchema } from "@/features/deliveries/shared/delivery-list-search";
import {
  attentionViewParams,
  defaultListView,
} from "@/features/deliveries/shared/delivery-list-views";
import { setupGuideQueries } from "@/features/onboarding/setup-guide/setup-guide.queries";
import { useOrganizationPermission } from "@/features/organizations/organization-permissions";
import { useActiveOrganization } from "@/features/organizations/organization-picker/use-active-organization";
import { rosterDriversQueries } from "@/features/roster-drivers/roster-drivers.queries";
import { OrganizationRequiredState } from "@/features/team/states/organization-required-state";

/**
 * The dispatch board, and the landing page after sign-in (by way of the
 * `/dashboard` redirect).
 */
export const Route = createFileRoute("/_protected/deliveries/")({
  component: RouteComponent,
  staticData: { crumb: "Dispatch board" },
  validateSearch: deliveryListSearchSchema,
  search: {
    middlewares: [stripSearchParams(deliveryListSearchSchema.parse({}))],
  },
  loaderDeps: ({ search }) => search,
  loader: async ({ context, deps }) => {
    const organizationId = context.session.activeOrganizationId;

    if (!organizationId) {
      return null;
    }

    const search = deliveryListSearchSchema.parse(deps);

    try {
      const view = search.status ?? defaultListView;
      const onMap = search.layout === "map";
      // The map has no tab for loads without a truck: it shows Active instead.
      const status = onMap ? mapBoardView(view) : view;

      // Names the customer filter's chip; a failure only leaves it unnamed,
      // so it runs alongside the list and never fails the loader.
      const customerPrefetch = search.customerId
        ? Promise.allSettled([
            context.queryClient.query(
              customersQueries.detail(organizationId, search.customerId)
            ),
          ])
        : Promise.resolve();

      // Names the driver filter's chip, on the same terms as the customer's.
      const driverPrefetch = search.rosterDriverId
        ? Promise.allSettled([
            context.queryClient.query(
              rosterDriversQueries.detail(organizationId, search.rosterDriverId)
            ),
          ])
        : Promise.resolve();

      // Unread badges, the sidebar's Needs attention count, the setup guide
      // and the map layout's trucks each show their own state: a failure
      // leaves them out, never the list. They are awaited so they are in the
      // server-rendered document.
      const hintsPrefetch = Promise.allSettled([
        context.queryClient.query(setupGuideQueries.progress(organizationId)),
        context.queryClient.query(messagesQueries.unread(organizationId)),
        context.queryClient.query(
          deliveriesQueries.list(organizationId, attentionViewParams)
        ),
        onMap
          ? context.queryClient.query(
              deliveriesQueries.livePositions(organizationId, {
                ...search,
                status,
              })
            )
          : Promise.resolve(),
        // The load selected on the map: its card reads its details.
        onMap && search.peek
          ? context.queryClient.query(
              deliveriesQueries.detail(organizationId, search.peek)
            )
          : Promise.resolve(),
      ]);

      const [list] = await Promise.all([
        context.queryClient.query(
          deliveriesQueries.list(organizationId, { ...search, status })
        ),
        customerPrefetch,
        driverPrefetch,
        hintsPrefetch,
      ]);

      return list;
    } catch {
      // Keep the failed query in the cache so the page can show its retry UI.
      return null;
    }
  },
});

function RouteComponent() {
  const { activeOrganizationId } = useActiveOrganization();

  const canCreateDeliveries = useOrganizationPermission({
    delivery: ["create"],
  });

  if (!activeOrganizationId) {
    return <OrganizationRequiredState />;
  }

  return (
    <DeliveriesPage
      canCreateDeliveries={canCreateDeliveries}
      organizationId={activeOrganizationId}
    />
  );
}
