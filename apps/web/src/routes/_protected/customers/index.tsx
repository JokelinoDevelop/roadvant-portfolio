import { createFileRoute, stripSearchParams } from "@tanstack/react-router";

import { CustomersPage } from "@/features/customers/customers-page";
import { customersQueries } from "@/features/customers/customers.queries";
import {
  customerListSearchSchema,
  toCustomerListQuery,
} from "@/features/customers/shared/customer-list-search";
import { useActiveOrganization } from "@/features/organizations/organization-picker/use-active-organization";
import { detentionSettingsQueries } from "@/features/settings/detention-settings/detention-settings.queries";
import { OrganizationRequiredState } from "@/features/team/states/organization-required-state";

export const Route = createFileRoute("/_protected/customers/")({
  component: RouteComponent,
  staticData: { crumb: "Customers" },
  validateSearch: customerListSearchSchema,
  search: {
    middlewares: [stripSearchParams(customerListSearchSchema.parse({}))],
  },
  loaderDeps: ({ search }) => search,
  loader: async ({ context, deps }) => {
    const organizationId = context.session.activeOrganizationId;

    if (!organizationId) {
      return null;
    }

    // The settings give a new customer's credit limit its currency; the list
    // and the dialog handle their own errors.
    await Promise.allSettled([
      context.queryClient.query(
        customersQueries.list(organizationId, toCustomerListQuery(deps))
      ),
      context.queryClient.query(
        detentionSettingsQueries.organization(organizationId)
      ),
      // The tabs' counts are a nicety; the list renders without them.
      context.queryClient.prefetchQuery(
        customersQueries.viewCounts(organizationId, deps.search)
      ),
    ]);

    return null;
  },
});

function RouteComponent() {
  const { activeOrganizationId } = useActiveOrganization();

  return activeOrganizationId ? (
    <CustomersPage organizationId={activeOrganizationId} />
  ) : (
    <OrganizationRequiredState />
  );
}
