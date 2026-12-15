import {
  createFileRoute,
  Link,
  stripSearchParams,
} from "@tanstack/react-router";

import { TopBar } from "@/components/app/top-bar";
import { accessorialsQueries } from "@/features/deliveries/accessorials/accessorials.queries";
import { deliveriesQueries } from "@/features/deliveries/deliveries.queries";
import { DeliveryDetailPage } from "@/features/deliveries/detail/delivery-detail-page";
import { DeliveryNotFound } from "@/features/deliveries/detail/delivery-not-found";
import { documentsQueries } from "@/features/deliveries/documents/documents.queries";
import { messagesQueries } from "@/features/deliveries/messages/messages.queries";
import { proofQueries } from "@/features/deliveries/proof/proof.queries";
import { deliveryDetailSearchSchema } from "@/features/deliveries/shared/delivery-detail-search";
import { trackingQueries } from "@/features/deliveries/tracking/tracking.queries";
import { useOrganizationPermission } from "@/features/organizations/organization-permissions";
import { useActiveOrganization } from "@/features/organizations/organization-picker/use-active-organization";
import { OrganizationRequiredState } from "@/features/team/states/organization-required-state";
import { isRecordId } from "@/lib/missing-record";

export const Route = createFileRoute("/_protected/deliveries/$id")({
  component: RouteComponent,
  staticData: { crumb: "Delivery details" },
  validateSearch: deliveryDetailSearchSchema,
  search: {
    middlewares: [stripSearchParams(deliveryDetailSearchSchema.parse({}))],
  },
  // `chat` is not a dependency: opening or closing the chat must not refetch
  // the page. A link that arrives with it open gets its thread prefetched.
  loaderDeps: ({ search }) => ({ activityPage: search.activityPage }),
  loader: async ({ context, params, deps, location }) => {
    const organizationId = context.session.activeOrganizationId;

    if (!organizationId || !isRecordId(params.id)) {
      return null;
    }

    // Each section handles its own query error; activity, tracking, proof,
    // documents, accessorials or messages failure must not hide details.
    // Points load progressively after hydration. A deep link with the chat
    // open renders its thread, so it is fetched with the rest.
    await Promise.allSettled([
      context.queryClient.query(
        deliveriesQueries.detail(organizationId, params.id)
      ),
      context.queryClient.query(
        deliveriesQueries.activity(organizationId, params.id, deps.activityPage)
      ),
      context.queryClient.query(
        trackingQueries.sessions(organizationId, params.id)
      ),
      context.queryClient.query(
        proofQueries.delivery(organizationId, params.id)
      ),
      context.queryClient.query(
        accessorialsQueries.delivery(organizationId, params.id)
      ),
      context.queryClient.query(
        documentsQueries.delivery(organizationId, params.id)
      ),
      context.queryClient.query(messagesQueries.unread(organizationId)),
      deliveryDetailSearchSchema.parse(location.search).chat
        ? context.queryClient.infiniteQuery(
            messagesQueries.thread(organizationId, params.id)
          )
        : undefined,
    ]);

    return null;
  },
});

function RouteComponent() {
  const { id } = Route.useParams();
  const { activeOrganizationId } = useActiveOrganization();

  const canCreateDeliveries = useOrganizationPermission({
    delivery: ["create"],
  });

  const canManageDocuments = useOrganizationPermission({
    document: ["manage"],
  });

  const canShareTracking = useOrganizationPermission({
    delivery: ["update"],
  });

  if (!activeOrganizationId) {
    return <OrganizationRequiredState />;
  }

  // A malformed id names nothing: answer without asking the API.
  if (!isRecordId(id)) {
    return (
      <>
        <TopBar parent={<Link to="/deliveries">Dispatch board</Link>} />
        <DeliveryNotFound />
      </>
    );
  }

  return (
    <DeliveryDetailPage
      canCreateDeliveries={canCreateDeliveries}
      canManageDocuments={canManageDocuments}
      canShareTracking={canShareTracking}
      id={id}
      organizationId={activeOrganizationId}
    />
  );
}
