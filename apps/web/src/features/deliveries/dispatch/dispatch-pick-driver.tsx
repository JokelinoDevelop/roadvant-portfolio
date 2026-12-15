import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { AppButton } from "@/components/app/app-button";
import { Button } from "@/components/ui/button";
import { rosterDriversQueries } from "@/features/roster-drivers/roster-drivers.queries";

import type { DeliveryListItem } from "../deliveries.types";
import { RosterDriverPicker } from "../driver-request/roster-driver-picker";
import { useSendDriverRequest } from "../driver-request/send-driver-request.mutation";
import {
  DriverCardBody,
  DriverCardButtons,
  DriverCardFooter,
  DriverCardHeader,
} from "./dispatch-driver-card";

type PickDriverProps = {
  row: DeliveryListItem;
  organizationId: string;
  /** Who has the load now, when it is being given to someone else. */
  currentName: string | null;
  /** Back to the driver's card; null when the load has nobody. */
  onBack: (() => void) | null;
  onDone: () => void;
  /** Asks someone by email instead; null when the load stays with our drivers. */
  onInvite: (() => void) | null;
};

/**
 * The organization's own drivers, ranked for the pickup. Picking one asks
 * to confirm, and confirming puts them on the load.
 */
export function PickDriver({
  row,
  organizationId,
  currentName,
  onBack,
  onDone,
  onInvite,
}: PickDriverProps) {
  const [selectedId, setSelectedId] = useState("");
  const roster = useQuery(rosterDriversQueries.pickable(organizationId, true));
  const assign = useSendDriverRequest(organizationId, row.id);

  const drivers = (roster.data?.data ?? []).filter(
    (driver) => !driver.archivedAt
  );

  const selected = drivers.find((driver) => driver.id === selectedId);

  async function confirm() {
    try {
      // An own driver is put on the load outright: no offer, so no expiry.
      await assign.mutateAsync({
        email: "",
        expiry: "never",
        rosterDriverId: selectedId,
      });

      onDone();
    } catch {
      // The mutation owns the toast. The choice stays for another try.
    }
  }

  return (
    <>
      <DriverCardHeader
        detail={
          <>
            <span className="font-mono">{row.loadNumber}</span>
            {currentName ? ` · instead of ${currentName}` : ""}
          </>
        }
        disabled={assign.isPending}
        onBack={onBack}
        title={currentName ? "Change driver" : "Assign driver"}
      />
      <DriverCardBody>
        <RosterDriverPicker
          deliveryId={row.id}
          disabled={assign.isPending}
          drivers={drivers}
          inCard
          onSelect={setSelectedId}
          organizationId={organizationId}
          selectedId={selectedId}
        />
        {!selected && onInvite ? (
          <button
            className="text-primary-text text-control focus-visible:ring-ring/40 justify-self-start rounded-sm font-medium outline-none hover:underline focus-visible:ring-2"
            onClick={onInvite}
            type="button"
          >
            Invite someone by email instead
          </button>
        ) : null}
      </DriverCardBody>
      {selected ? (
        <DriverCardFooter>
          <p className="text-sm text-pretty">
            {currentName ? "Give " : "Assign "}
            {currentName ? (
              <span className="font-mono">{row.loadNumber}</span>
            ) : (
              <span className="font-medium">{selected.name}</span>
            )}
            {" to "}
            {currentName ? (
              <span className="font-medium">{selected.name}</span>
            ) : (
              <span className="font-mono">{row.loadNumber}</span>
            )}
            {currentName ? ` instead of ${currentName}` : ""}? They get the load
            right away.
          </p>
          <DriverCardButtons>
            <Button
              disabled={assign.isPending}
              onClick={() => setSelectedId("")}
              size="sm"
              variant="outline"
            >
              Cancel
            </Button>
            <AppButton isLoading={assign.isPending} onClick={confirm} size="sm">
              {currentName ? "Change driver" : "Assign driver"}
            </AppButton>
          </DriverCardButtons>
        </DriverCardFooter>
      ) : null}
    </>
  );
}
