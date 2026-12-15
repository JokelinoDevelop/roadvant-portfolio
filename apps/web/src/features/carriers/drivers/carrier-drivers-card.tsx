import { useMutationState, useQuery } from "@tanstack/react-query";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { useState } from "react";
import { z } from "zod";

import { SectionCard, SectionCardAction } from "@/components/app/section-card";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";
import { useOrganizationPermission } from "@/features/organizations/organization-permissions";

import { carriersKeys, carriersQueries } from "../carriers.queries";
import type { Carrier } from "../carriers.types";
import { CarrierDriverRow } from "./carrier-driver-row";
import { CreateCarrierDriverDialog } from "./create-carrier-driver/create-carrier-driver-dialog";

const pendingVariablesSchema = z.object({ driverId: z.string() });

type CarrierDriversCardProps = {
  organizationId: string;
  carrier: Carrier;
};

/** The carrier's address book of drivers that driver requests can be sent to. */
export function CarrierDriversCard({
  organizationId,
  carrier,
}: CarrierDriversCardProps) {
  const { archivedDrivers } = useSearch({
    from: "/_protected/carriers/$carrierId",
  });

  const navigate = useNavigate({ from: "/carriers/$carrierId" });
  const [adding, setAdding] = useState(false);
  const canEditDrivers = useOrganizationPermission({ carrier: ["update"] });

  const { data, isError, isPending, refetch } = useQuery(
    carriersQueries.drivers(organizationId, carrier.id, archivedDrivers)
  );

  const pendingIds = useMutationState({
    filters: {
      mutationKey: carriersKeys.driverWrites(organizationId, carrier.id),
      status: "pending",
    },
    select: (mutation) =>
      pendingVariablesSchema.safeParse(mutation.state.variables).data?.driverId,
  });

  return (
    <SectionCard
      action={
        <div className="flex items-center gap-4">
          <div className="text-muted-foreground text-control flex items-center gap-2">
            <Checkbox
              checked={archivedDrivers}
              id="carrier-drivers-archived"
              onCheckedChange={(checked) => {
                void navigate({
                  resetScroll: false,
                  search: (previous) => ({
                    ...previous,
                    archivedDrivers: checked,
                  }),
                });
              }}
            />
            <label htmlFor="carrier-drivers-archived">Show archived</label>
          </div>
          {canEditDrivers ? (
            <SectionCardAction onClick={() => setAdding(true)}>
              <Plus aria-hidden="true" />
              Add driver
            </SectionCardAction>
          ) : null}
        </div>
      }
      title="Drivers"
    >
      {isPending ? <Skeleton className="h-20" /> : null}
      {isError ? (
        <div className="text-muted-foreground text-sm" role="alert">
          Couldn&apos;t load drivers.{" "}
          <Button
            onClick={() => {
              void refetch();
            }}
            size="sm"
            variant="ghost"
          >
            Retry
          </Button>
        </div>
      ) : null}
      {data && data.length === 0 ? (
        <p className="text-muted-foreground text-sm">
          {archivedDrivers
            ? "No drivers saved for this carrier."
            : "No current drivers. Add one, or save a new email when sending a driver request."}
        </p>
      ) : null}
      {data && data.length > 0 ? (
        <ul className="divide-border-soft grid divide-y">
          {data.map((driver) => (
            <CarrierDriverRow
              driver={driver}
              key={driver.id}
              organizationId={organizationId}
              pending={pendingIds.includes(driver.id)}
            />
          ))}
        </ul>
      ) : null}
      <CreateCarrierDriverDialog
        carrier={carrier}
        onOpenChange={setAdding}
        open={adding}
        organizationId={organizationId}
      />
    </SectionCard>
  );
}
