import { useMutationState, useQuery } from "@tanstack/react-query";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { useState } from "react";
import { z } from "zod";

import { EmptyState } from "@/components/app/empty-state";
import {
  SectionCard,
  SectionCardAction,
  SectionCardNote,
} from "@/components/app/section-card";
import { DataTableError } from "@/components/table/data-table-error";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useOrganizationPermission } from "@/features/organizations/organization-permissions";
import { useOrganizationTimeZone } from "@/features/organizations/use-organization-time-zone";

import { customersKeys, customersQueries } from "../customers.queries";
import type { Customer } from "../customers.types";
import { CreateCustomerLocationDialog } from "./create-customer-location/create-customer-location-dialog";
import { CustomerLocationRow } from "./customer-location-row";
import { emptyCustomerLocationFields } from "./shared/customer-location-fields-schema";

const pendingVariablesSchema = z.object({ locationId: z.string() });

type CustomerLocationsCardProps = {
  organizationId: string;
  customer: Pick<Customer, "id">;
};

/**
 * The customer's places that stops can be planned from. Archived ones stay
 * out of the way behind a link that shows only while there are some.
 */
export function CustomerLocationsCard({
  organizationId,
  customer,
}: CustomerLocationsCardProps) {
  const { archivedLocations } = useSearch({
    from: "/_protected/customers/$customerId",
  });

  const navigate = useNavigate({ from: "/customers/$customerId" });
  const timeZone = useOrganizationTimeZone();
  const [adding, setAdding] = useState(false);

  const canManageCustomers = useOrganizationPermission({
    customer: ["manage"],
  });

  // Always with the archived ones, so the link can say how many there are.
  const { data, error, isError, isPending, refetch } = useQuery(
    customersQueries.locations(organizationId, customer.id, true)
  );

  const archivedCount =
    data?.filter((location) => location.archivedAt).length ?? 0;

  const shown = archivedLocations
    ? data
    : data?.filter((location) => !location.archivedAt);

  const pendingIds = useMutationState({
    filters: {
      mutationKey: customersKeys.locationWrites(organizationId, customer.id),
      status: "pending",
    },
    select: (mutation) =>
      pendingVariablesSchema.safeParse(mutation.state.variables).data
        ?.locationId,
  });

  return (
    <SectionCard
      action={
        <div className="flex items-center gap-4">
          {archivedCount > 0 ? (
            <button
              className="text-muted-foreground text-control focus-visible:ring-ring/40 rounded-sm underline-offset-4 outline-none hover:underline focus-visible:ring-2"
              onClick={() => {
                void navigate({
                  resetScroll: false,
                  search: (previous) => ({
                    ...previous,
                    archivedLocations: !archivedLocations,
                  }),
                });
              }}
              type="button"
            >
              {archivedLocations
                ? "Hide archived"
                : `Show ${archivedCount} archived`}
            </button>
          ) : null}
          {canManageCustomers ? (
            <SectionCardAction onClick={() => setAdding(true)}>
              <Plus aria-hidden="true" />
              Add place
            </SectionCardAction>
          ) : null}
        </div>
      }
      title={
        <span className="flex items-baseline gap-2">
          Saved places
          {shown && shown.length > 0 ? (
            <SectionCardNote>{shown.length}</SectionCardNote>
          ) : null}
        </span>
      }
    >
      {isPending ? (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
          <RowSkeleton />
          <RowSkeleton />
        </div>
      ) : null}
      {isError ? (
        <DataTableError
          description="Check your connection and try loading them again."
          error={error}
          onRetry={() => {
            void refetch();
          }}
          title="Couldn't load locations"
        />
      ) : null}
      {shown?.length === 0 ? (
        <EmptyState
          framed
          action={
            canManageCustomers ? (
              <Button
                onClick={() => setAdding(true)}
                size="sm"
                variant="outline"
              >
                Add place
              </Button>
            ) : undefined
          }
          description="Save the docks and warehouses you pick up from and deliver to, then pick them when planning stops."
          illustration="no-requests"
          title="No saved places yet"
        />
      ) : null}
      {shown && shown.length > 0 ? (
        <ul className="divide-border-soft grid grid-cols-[minmax(0,1fr)] divide-y">
          {shown.map((location) => (
            <CustomerLocationRow
              key={location.id}
              location={location}
              organizationId={organizationId}
              pending={pendingIds.includes(location.id)}
            />
          ))}
        </ul>
      ) : null}
      <CreateCustomerLocationDialog
        customerId={customer.id}
        defaultValues={emptyCustomerLocationFields(timeZone)}
        onOpenChange={setAdding}
        open={adding}
        organizationId={organizationId}
        prefilled={false}
      />
    </SectionCard>
  );
}

function RowSkeleton() {
  return (
    <div className="flex items-start gap-3">
      <Skeleton className="hidden size-7 shrink-0 sm:block" />
      <div className="grid flex-1 gap-2">
        <Skeleton className="h-4 w-40" />
        <Skeleton className="h-3.5 w-64 max-w-full" />
      </div>
    </div>
  );
}
