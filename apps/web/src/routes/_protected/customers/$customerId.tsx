import type { QueryClient } from "@tanstack/react-query";
import { createFileRoute, stripSearchParams } from "@tanstack/react-router";

import { customersQueries } from "@/features/customers/customers.queries";
import {
  CustomerDetailPage,
  CustomerNotFound,
} from "@/features/customers/detail/customer-detail-page";
import {
  customerLoadsCount,
  customerLoadsParams,
  customerRecentLoadsParams,
} from "@/features/customers/detail/customer-loads";
import { customerDetailSearchSchema } from "@/features/customers/shared/customer-detail-search";
import { resolveCustomerPerformanceRange } from "@/features/customers/shared/customer-performance-period";
import type { CustomerPerformancePeriod } from "@/features/customers/shared/customer-performance-period";
import { deliveriesQueries } from "@/features/deliveries/deliveries.queries";
import { useActiveOrganization } from "@/features/organizations/organization-picker/use-active-organization";
import { organizationsQueries } from "@/features/organizations/organizations.queries";
import { detentionSettingsQueries } from "@/features/settings/detention-settings/detention-settings.queries";
import { OrganizationRequiredState } from "@/features/team/states/organization-required-state";
import { isRecordId } from "@/lib/missing-record";

export const Route = createFileRoute("/_protected/customers/$customerId")({
  component: RouteComponent,
  staticData: { crumb: "Customer details" },
  validateSearch: customerDetailSearchSchema,
  search: {
    middlewares: [stripSearchParams(customerDetailSearchSchema.parse({}))],
  },
  // Showing or hiding archived places and contacts needs no request.
  loaderDeps: ({ search }) => ({
    tab: search.tab,
    loads: search.loads,
    page: search.page,
    pageSize: search.pageSize,
    period: search.period,
  }),
  loader: async ({ context, params, deps }) => {
    const organizationId = context.session.activeOrganizationId;

    if (!organizationId || !isRecordId(params.customerId)) {
      return null;
    }

    const { queryClient } = context;

    // Each section handles its own query error, so one failure must not hide
    // the rest. Only the ranged performance waits for the zone.
    const [performanceRange] = await Promise.all([
      prefetchRangedPerformance(
        queryClient,
        organizationId,
        params.customerId,
        deps.period
      ),
      Promise.allSettled([
        queryClient.query(
          customersQueries.detail(organizationId, params.customerId)
        ),
        // All-time, the default period's numbers.
        queryClient.query(
          customersQueries.performance(organizationId, params.customerId, null)
        ),
        // Places and contacts with their archived ones, which the page hides.
        queryClient.query(
          customersQueries.locations(organizationId, params.customerId, true)
        ),
        queryClient.query(
          customersQueries.contacts(organizationId, params.customerId, true)
        ),
        // The overview's latest loads, or the Loads tab's page of them.
        queryClient.query(
          deliveriesQueries.list(
            organizationId,
            deps.tab === "loads"
              ? customerLoadsParams(
                  params.customerId,
                  deps.loads,
                  deps.page,
                  deps.pageSize
                )
              : customerRecentLoadsParams(params.customerId)
          )
        ),
        // The Loads tab's count, and the loads under way for "Active loads".
        queryClient.query(
          customerLoadsCount(organizationId, params.customerId, "all")
        ),
        queryClient.query(
          customerLoadsCount(organizationId, params.customerId, "current")
        ),
        // The currency a new credit limit starts in.
        queryClient.query(
          detentionSettingsQueries.organization(organizationId)
        ),
      ]),
    ]);

    // Returned so the page renders the period this loader fetched instead of
    // re-reading the clock, which could cross midnight between server and client.
    return { performanceRange };
  },
});

/**
 * Prefetches the numbers' period, which needs the organization's zone.
 * Returns the dates, or undefined when the zone is unknown.
 */
async function prefetchRangedPerformance(
  queryClient: QueryClient,
  organizationId: string,
  customerId: string,
  period: CustomerPerformancePeriod
) {
  const timeZone = await findTimeZone(queryClient, organizationId);

  if (!timeZone) {
    return;
  }

  const range = resolveCustomerPerformanceRange(period, timeZone, new Date());

  if (range) {
    // The numbers handle their own error; a failure here must not fail the page.
    await Promise.allSettled([
      queryClient.query(
        customersQueries.performance(organizationId, customerId, range)
      ),
    ]);
  }

  return range;
}

/**
 * The organization's zone, from the list the protected layout already cached.
 * Undefined if it is missing; the page then resolves the period itself.
 */
async function findTimeZone(
  queryClient: QueryClient,
  organizationId: string
): Promise<string | undefined> {
  try {
    const organizations = await queryClient.query(
      organizationsQueries.listLoggedInUserOrganizations()
    );

    return organizations.find(({ id }) => id === organizationId)?.timeZone;
  } catch {
    // The layout surfaces a failed organization list; the page falls back.
  }
}

function RouteComponent() {
  const { customerId } = Route.useParams();
  const loaderData = Route.useLoaderData();
  const { activeOrganizationId } = useActiveOrganization();

  if (!activeOrganizationId) {
    return <OrganizationRequiredState />;
  }

  if (!isRecordId(customerId)) {
    return <CustomerNotFound />;
  }

  return (
    <CustomerDetailPage
      customerId={customerId}
      key={`${activeOrganizationId}:${customerId}`}
      loadedPerformanceRange={loaderData?.performanceRange}
      organizationId={activeOrganizationId}
    />
  );
}
