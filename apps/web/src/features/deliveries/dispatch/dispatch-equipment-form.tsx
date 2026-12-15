import { MAX_EQUIPMENT_NUMBER_LENGTH } from "@roadvant/shared/carriers";
import { useId, useState } from "react";

import { AppButton } from "@/components/app/app-button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

import type { DeliveryListItem } from "../deliveries.types";
import { useEditDeliveryDetails } from "../edit-details/edit-details.mutation";
import {
  DriverCardBody,
  DriverCardButtons,
  DriverCardFooter,
} from "./dispatch-driver-card";

type EquipmentFormProps = {
  row: DeliveryListItem;
  organizationId: string;
  onDone: () => void;
};

/** The truck and trailer numbers as painted; saving is the confirmation. */
export function EquipmentForm({
  row,
  organizationId,
  onDone,
}: EquipmentFormProps) {
  const id = useId();
  const [truck, setTruck] = useState(row.truckNumber ?? "");
  const [trailer, setTrailer] = useState(row.trailerNumber ?? "");
  const save = useEditDeliveryDetails(organizationId, row.id);

  const unchanged =
    truck.trim() === (row.truckNumber ?? "") &&
    trailer.trim() === (row.trailerNumber ?? "");

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();

        save.mutate(
          {
            trailerNumber: trailer.trim() || null,
            truckNumber: truck.trim() || null,
          },
          { onSuccess: onDone }
        );
      }}
    >
      <DriverCardBody>
        <div className="grid grid-cols-2 gap-2.5">
          <label className="grid gap-1.5" htmlFor={`${id}-truck`}>
            <span className="text-xs font-medium">Truck</span>
            <Input
              // The card opened on purpose to change these.
              // oxlint-disable-next-line jsx-a11y/no-autofocus
              autoFocus
              disabled={save.isPending}
              id={`${id}-truck`}
              maxLength={MAX_EQUIPMENT_NUMBER_LENGTH}
              onChange={(event) => setTruck(event.target.value)}
              value={truck}
            />
          </label>
          <label className="grid gap-1.5" htmlFor={`${id}-trailer`}>
            <span className="text-xs font-medium">Trailer</span>
            <Input
              disabled={save.isPending}
              id={`${id}-trailer`}
              maxLength={MAX_EQUIPMENT_NUMBER_LENGTH}
              onChange={(event) => setTrailer(event.target.value)}
              value={trailer}
            />
          </label>
        </div>
      </DriverCardBody>
      <DriverCardFooter>
        <DriverCardButtons>
          <Button
            disabled={save.isPending}
            onClick={onDone}
            size="sm"
            type="button"
            variant="outline"
          >
            Cancel
          </Button>
          <AppButton
            disabled={unchanged}
            isLoading={save.isPending}
            size="sm"
            type="submit"
          >
            Save
          </AppButton>
        </DriverCardButtons>
      </DriverCardFooter>
    </form>
  );
}
