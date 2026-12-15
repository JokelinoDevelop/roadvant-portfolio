import { createFileRoute, stripSearchParams } from "@tanstack/react-router";

import { deliveriesQueries } from "@/features/deliveries/deliveries.queries";
import { useActiveOrganization } from "@/features/organizations/organization-picker/use-active-organization";
import {
  RosterDriverDetailPage,
  RosterDriverNotFound,
} from "@/features/roster-drivers/detail/roster-driver-detail-page";
import {
  rosterDriverLoadsParams,
  rosterDriverOpenLoadsParams,
  rosterDriverRecentLoadsParams,
} from "@/features/roster-drivers/detail/roster-driver-loads";
import { rosterDriversQueries } from "@/features/roster-drivers/roster-drivers.queries";
import { rosterDriverDetailSearchSchema } from "@/features/roster-drivers/shared/roster-driver-detail-search";
import { OrganizationRequiredState } from "@/features/team/states/organization-required-state";
import { isRecordId } from "@/lib/missing-record";

export const Route = createFileRoute("/_protected/drivers/$rosterDriverId")({
  component: RouteComponent,
  staticData: { crumb: "Driver details" },
  validateSearch: rosterDriverDetailSearchSchema,
  search: {
    middlewares: [stripSearchParams(rosterDriverDetailSearchSchema.parse({}))],
  },
  loaderDeps: ({ search }) => search,
  loader: async ({ context, deps, params }) => {
    const organizationId = context.session.activeOrganizationId;

    if (!organizationId || !isRecordId(params.rosterDriverId)) {
      return null;
    }

    // Each section handles its own query error, so one failure must not hide the rest.
    await Promise.allSettled([
      context.queryClient.query(
        rosterDriversQueries.detail(organizationId, params.rosterDriverId)
      ),
      context.queryClient.query(
        rosterDriversQueries.performance(organizationId, params.rosterDriverId)
      ),
      // The running load, for "Right now".
      context.queryClient.query(
        deliveriesQueries.list(
          organizationId,
          rosterDriverOpenLoadsParams(params.rosterDriverId)
        )
      ),
      // The overview's latest loads, or the Loads tab's page of them.
      context.queryClient.query(
        deliveriesQueries.list(
          organizationId,
          deps.tab === "loads"
            ? rosterDriverLoadsParams(
                params.rosterDriverId,
                deps.loads,
                deps.page,
                deps.pageSize
              )
            : rosterDriverRecentLoadsParams(params.rosterDriverId)
        )
      ),
    ]);

    return null;
  },
});

function RouteComponent() {
  const { rosterDriverId } = Route.useParams();
  const { activeOrganizationId } = useActiveOrganization();

  if (!activeOrganizationId) {
    return <OrganizationRequiredState />;
  }

  if (!isRecordId(rosterDriverId)) {
    return <RosterDriverNotFound />;
  }

  return (
    <RosterDriverDetailPage
      key={`${activeOrganizationId}:${rosterDriverId}`}
      organizationId={activeOrganizationId}
      rosterDriverId={rosterDriverId}
    />
  );
}
