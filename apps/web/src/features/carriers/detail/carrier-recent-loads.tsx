import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";

import { DEFAULT_PAGE_SIZE } from "@/components/table/page-size-options";
import { deliveriesQueries } from "@/features/deliveries/deliveries.queries";
import type { DeliveryListParams } from "@/features/deliveries/shared/delivery-list-search";
import { RelatedLoadsCard } from "@/features/deliveries/shared/related-loads-card";

/** The carrier's most recently updated loads in every status. */
export function carrierRecentLoadsParams(
  carrierId: string
): DeliveryListParams {
  return {
    carrierId,
    page: 1,
    pageSize: DEFAULT_PAGE_SIZE,
    search: "",
    status: "all",
  };
}

type CarrierRecentLoadsProps = {
  organizationId: string;
  carrierId: string;
};

export function CarrierRecentLoads({
  organizationId,
  carrierId,
}: CarrierRecentLoadsProps) {
  const query = useQuery(
    deliveriesQueries.list(organizationId, carrierRecentLoadsParams(carrierId))
  );

  const { data } = query;

  return (
    <RelatedLoadsCard
      action={
        data && data.meta.total > data.data.length ? (
          <Link
            className="text-primary-text text-control font-medium underline-offset-4 hover:underline"
            search={{ carrierId, status: "all" }}
            to="/deliveries"
          >
            See all {data.meta.total}
          </Link>
        ) : null
      }
      emptyMessage="Loads handed to this carrier show up here."
      query={query}
      showCustomer
      title="Recent loads"
    />
  );
}
