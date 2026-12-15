import { ChevronDown } from "lucide-react";
import { useState } from "react";
import type { ReactNode } from "react";

import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

import type { DeliveryListItem } from "../deliveries.types";
import { CurrentDriver } from "./dispatch-current-driver";
import { RequestDriver } from "./dispatch-driver-request";
import { PickDriver } from "./dispatch-pick-driver";
import { driverName } from "./dispatch-row";

/** What the card shows: the driver, the drivers to pick from, or a question. */
type View = "driver" | "pick" | "request" | "remove" | "equipment";

type DispatchDriverPopoverProps = {
  row: DeliveryListItem;
  organizationId: string;
  /** The row's driver cell, which becomes the button. */
  children: ReactNode;
};

/**
 * The load's driver from its row. The driver cell opens a card of who has
 * the load, with their truck, trailer and phone, and what can be done from
 * here: give it to someone else, correct the equipment, or take it back.
 * A load nobody has opens straight on who can take it: the organization's
 * drivers to pick from, or for a carrier's load the request to its driver.
 * Every change asks before it is made.
 */
export function DispatchDriverPopover({
  row,
  organizationId,
  children,
}: DispatchDriverPopoverProps) {
  const [open, setOpen] = useState(false);
  const name = driverName(row);

  return (
    <Popover onOpenChange={setOpen} open={open}>
      <PopoverTrigger
        render={
          <button
            aria-label={
              name
                ? `${name}, driver of ${row.loadNumber}`
                : `Assign a driver to ${row.loadNumber}`
            }
            className="group/driver hover:bg-muted focus-visible:bg-muted data-popup-open:bg-muted -mx-2 flex w-[calc(100%+1rem)] cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-left outline-none"
            type="button"
          />
        }
      >
        <span className="min-w-0 flex-1">{children}</span>
        <ChevronDown
          aria-hidden="true"
          className="text-muted-foreground size-3.5 shrink-0 opacity-0 group-hover/driver:opacity-100 group-focus-visible/driver:opacity-100 group-data-popup-open/driver:opacity-100"
        />
      </PopoverTrigger>
      <PopoverContent
        align="start"
        // Never taller than the room the window leaves beside the row.
        className="max-h-(--available-height) w-[min(24rem,calc(100vw-2rem))] overflow-y-auto"
      >
        {/* The card's own sections reach the edges: header, body, footer. */}
        <div className="-m-2.5">
          <DriverCard
            onClose={() => setOpen(false)}
            organizationId={organizationId}
            row={row}
          />
        </div>
      </PopoverContent>
    </Popover>
  );
}

type DriverCardProps = {
  row: DeliveryListItem;
  organizationId: string;
  onClose: () => void;
};

function DriverCard({ row, organizationId, onClose }: DriverCardProps) {
  const name = driverName(row);
  // A carrier's drivers are asked, with an expiry; own drivers are picked.
  const assignView = row.carrier ? "request" : "pick";
  // Read once: the card keeps its view while the row refreshes under it.
  const [view, setView] = useState<View>(name ? "driver" : assignView);
  const toDriver = name ? () => setView("driver") : null;

  if (view === "request") {
    return (
      <RequestDriver
        onBack={row.carrier ? toDriver : () => setView("pick")}
        onCancel={onClose}
        onDone={onClose}
        organizationId={organizationId}
        row={row}
      />
    );
  }

  if (view === "pick" || !name) {
    return (
      <PickDriver
        currentName={name}
        onBack={toDriver}
        onDone={onClose}
        // A load one of our drivers runs only goes to another of them.
        onInvite={row.rosterDriver ? null : () => setView("request")}
        organizationId={organizationId}
        row={row}
      />
    );
  }

  return (
    <CurrentDriver
      name={name}
      onChange={() => setView(assignView)}
      onClose={onClose}
      onView={setView}
      organizationId={organizationId}
      row={row}
      view={view}
    />
  );
}
