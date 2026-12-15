import { Pencil, Repeat, Warehouse } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

import { formatLocationAddress } from "../locations/shared/format-location-address";

export type StopAddress = {
  locationName: string;
  street: string;
  city: string;
  region: string;
  postalCode: string;
  country: string;
  timeZone: string;
};

type StopAddressCardProps = {
  /** The stop's own copy of the picked location's address. */
  address: StopAddress;
  /** The referenced location is archived: it stays on this stop only. */
  archived: boolean;
  disabled: boolean;
  onChange: () => void;
  onEdit: () => void;
};

/** A picked location, collapsed to what the planner needs to confirm it. */
export function StopAddressCard({
  address,
  archived,
  disabled,
  onChange,
  onEdit,
}: StopAddressCardProps) {
  return (
    <section
      aria-label="Picked customer location"
      className="bg-muted/40 flex flex-wrap items-start gap-3 rounded-lg border p-3"
    >
      <span
        aria-hidden="true"
        className="bg-background text-muted-foreground flex size-8 shrink-0 items-center justify-center rounded-md border"
      >
        <Warehouse className="size-4" />
      </span>
      <div className="grid min-w-48 flex-1 gap-0.5">
        <span className="flex flex-wrap items-center gap-2">
          <span className="min-w-0 truncate font-medium">
            {address.locationName}
          </span>
          {archived ? <Badge variant="outline-muted">Archived</Badge> : null}
        </span>
        <span className="text-muted-foreground text-sm wrap-break-word">
          {formatLocationAddress(address)}
        </span>
      </div>
      <div className="-my-0.5 ml-auto flex shrink-0 gap-1">
        <Button
          disabled={disabled}
          onClick={onChange}
          size="sm"
          type="button"
          variant="ghost"
        >
          <Repeat aria-hidden="true" />
          Change
        </Button>
        <Button
          disabled={disabled}
          onClick={onEdit}
          size="sm"
          type="button"
          variant="ghost"
        >
          <Pencil aria-hidden="true" />
          Edit
        </Button>
      </div>
    </section>
  );
}
