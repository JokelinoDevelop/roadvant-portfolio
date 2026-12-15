import { createFileRoute, stripSearchParams } from "@tanstack/react-router";

import { carriersQueries } from "@/features/carriers/carriers.queries";
import {
  CarrierDetailPage,
  CarrierNotFound,
} from "@/features/carriers/detail/carrier-detail-page";
import { carrierRecentLoadsParams } from "@/features/carriers/detail/carrier-recent-loads";
import { carrierDetailSearchSchema } from "@/features/carriers/shared/carrier-detail-search";
import { deliveriesQueries } from "@/features/deliveries/deliveries.queries";
import { useActiveOrganization } from "@/features/organizations/organization-picker/use-active-organization";
import { OrganizationRequiredState } from "@/features/team/states/organization-required-state";
import { isRecordId } from "@/lib/missing-record";

export const Route = createFileRoute("/_protected/carriers/$carrierId")({
  component: RouteComponent,
  staticData: { crumb: "Carrier details" },
  validateSearch: carrierDetailSearchSchema,
  search: {
    middlewares: [stripSearchParams(carrierDetailSearchSchema.parse({}))],
  },
  loaderDeps: ({ search }) => ({ archivedDrivers: search.archivedDrivers }),
  loader: async ({ context, params, deps }) => {
    const organizationId = context.session.activeOrganizationId;

    if (!organizationId || !isRecordId(params.carrierId)) {
      return null;
    }

    // Each section handles its own query error, so one failure must not hide the rest.
    await Promise.allSettled([
      context.queryClient.query(
        carriersQueries.detail(organizationId, params.carrierId)
      ),
      context.queryClient.query(
        carriersQueries.performance(organizationId, params.carrierId)
      ),
      context.queryClient.query(
        carriersQueries.drivers(
          organizationId,
          params.carrierId,
          deps.archivedDrivers
        )
      ),
      context.queryClient.query(
        deliveriesQueries.list(
          organizationId,
          carrierRecentLoadsParams(params.carrierId)
        )
      ),
    ]);

    return null;
  },
});

function RouteComponent() {
  const { carrierId } = Route.useParams();
  const { activeOrganizationId } = useActiveOrganization();

  if (!activeOrganizationId) {
    return <OrganizationRequiredState />;
  }

  if (!isRecordId(carrierId)) {
    return <CarrierNotFound />;
  }

  return (
    <CarrierDetailPage
      carrierId={carrierId}
      key={`${activeOrganizationId}:${carrierId}`}
      organizationId={activeOrganizationId}
    />
  );
}
