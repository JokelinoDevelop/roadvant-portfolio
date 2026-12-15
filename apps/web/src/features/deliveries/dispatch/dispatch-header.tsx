import { useQuery } from "@tanstack/react-query";

import { LayoutSwitch } from "@/components/app/layout-switch";
import type { BoardLayout } from "@/components/app/layout-switch";
import { ListPageHeader } from "@/components/app/list-page-header";
import { TableSearch } from "@/components/table/table-search";
import { useOrganizationTimeZone } from "@/features/organizations/use-organization-time-zone";
import { useIsMobile } from "@/hooks/use-mobile";
import { useNow } from "@/hooks/use-now";

import { NewDeliveryButton } from "../create-delivery/new-delivery-button";
import { deliveriesQueries } from "../deliveries.queries";
import type { ResolvedDeliveryListSearch } from "../shared/delivery-list-search";
import type { DeliveryListView } from "../shared/delivery-list-views";
import { DeliveriesFilterMenu } from "../table/deliveries-filters";

const boardLayouts = ["list", "map", "schedule"] as const;

type DispatchHeaderProps = {
  organizationId: string;
  search: ResolvedDeliveryListSearch;
  onLayoutChange: (layout: BoardLayout) => void;
  onStatusChange: (status: DeliveryListView) => void;
  onCarrierChange: (carrierId: string | undefined) => void;
  onCustomerChange: (customerId: string | undefined) => void;
  onDriverChange: (rosterDriverId: string | undefined) => void;
  onDayChange: (day: string | undefined) => void;
};

/**
 * The board's title under the organization's date and time, with the
 * List / Map / Schedule switch, the search, Filter and New load beside it.
 */
export function DispatchHeader({
  organizationId,
  search,
  onLayoutChange,
  onStatusChange,
  onCarrierChange,
  onCustomerChange,
  onDriverChange,
  onDayChange,
}: DispatchHeaderProps) {
  const isPhone = useIsMobile();
  // The list's own query, for the filter menu's counts.
  const { data } = useQuery(deliveriesQueries.list(organizationId, search));

  return (
    <ListPageHeader eyebrow={<OrganizationClock />} title="Dispatch board">
      <LayoutSwitch
        layouts={boardLayouts}
        onValueChange={onLayoutChange}
        value={search.layout ?? "list"}
      />
      {/* The same on every layout, so switching one moves nothing. */}
      <div className="flex min-w-0 items-center gap-2 max-sm:w-full sm:gap-3">
        <TableSearch
          className="max-sm:min-w-0 max-sm:flex-1 md:w-96"
          placeholder={
            isPhone
              ? "Filter loads…"
              : "Filter loads by ID, customer, city or driver…"
          }
        />
        <DeliveriesFilterMenu
          appearance="header"
          onCarrierChange={onCarrierChange}
          onCustomerChange={onCustomerChange}
          onDayChange={onDayChange}
          onDriverChange={onDriverChange}
          onStatusChange={onStatusChange}
          organizationId={organizationId}
          scope={search.layout === "schedule" ? "schedule" : "board"}
          search={search}
          today={data?.meta.today}
        />
        <NewDeliveryButton />
      </div>
    </ListPageHeader>
  );
}

/**
 * "Tuesday, November 24 · 8:02 AM Central Time" on the organization's clock.
 * Empty until the client clock is known, so server and client agree.
 */
function OrganizationClock() {
  const now = useNow(30_000);
  const timeZone = useOrganizationTimeZone();

  if (now === null) {
    return null;
  }

  const day = new Intl.DateTimeFormat("en-US", {
    day: "numeric",
    month: "long",
    timeZone,
    weekday: "long",
  }).format(now);

  const time = new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
    timeZone,
    timeZoneName: "longGeneric",
  }).format(now);

  return (
    <>
      {day} · {time}
    </>
  );
}
