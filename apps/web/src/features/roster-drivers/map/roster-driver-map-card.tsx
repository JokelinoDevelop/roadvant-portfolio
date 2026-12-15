import { Link } from "@tanstack/react-router";
import { X } from "lucide-react";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button, buttonVariants } from "@/components/ui/button";
import { getInitials } from "@/utils/get-initials";

import type { RosterDriverOnMap } from "../roster-drivers.types";
import { RosterDriverStatusChip } from "../shared/roster-driver-availability";
import { rosterDriverLocation } from "../shared/roster-driver-location";

type RosterDriverMapCardProps = {
  driver: RosterDriverOnMap;
  onClose: () => void;
};

/**
 * The driver selected on the map: who they are, what they are doing, where
 * they are and how that is known, and the ways on to their page and load.
 */
export function RosterDriverMapCard({
  driver,
  onClose,
}: RosterDriverMapCardProps) {
  const { delivery } = driver.availability;
  const location = rosterDriverLocation(driver);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-start gap-3">
        <Avatar>
          <AvatarFallback>{getInitials(driver.name)}</AvatarFallback>
        </Avatar>
        <div className="grid min-w-0 flex-1 gap-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h3 className="truncate text-base font-semibold">{driver.name}</h3>
            <RosterDriverStatusChip
              archived={false}
              availability={driver.availability}
            />
          </div>
          <p className="text-muted-foreground text-control">
            {location.place ?? "No known location"}
            {location.source ? <> · {location.source}</> : null}
          </p>
        </div>
        <Button
          aria-label="Close driver details"
          onClick={onClose}
          size="icon-sm"
          variant="ghost"
        >
          <X aria-hidden="true" />
        </Button>
      </div>
      <div className="flex flex-wrap gap-2">
        <Link
          className={buttonVariants({ size: "sm" })}
          params={{ rosterDriverId: driver.id }}
          to="/drivers/$rosterDriverId"
        >
          Open driver
        </Link>
        {delivery ? (
          <Link
            className={buttonVariants({ size: "sm", variant: "outline" })}
            params={{ id: delivery.id }}
            to="/deliveries/$id"
          >
            Open load {delivery.loadNumber}
          </Link>
        ) : null}
      </div>
    </div>
  );
}
