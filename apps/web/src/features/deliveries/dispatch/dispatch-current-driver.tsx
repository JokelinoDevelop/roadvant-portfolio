import { Link } from "@tanstack/react-router";
import { ArrowLeftRight, UserRound, UserRoundX } from "lucide-react";

import { AppButton } from "@/components/app/app-button";
import { StatusDot } from "@/components/app/status-badge";
import type { StatusDotTone } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
import { PopoverTitle } from "@/components/ui/popover";
import { getInitials } from "@/utils/get-initials";

import type { DeliveryListItem } from "../deliveries.types";
import { useRevokeDriverRequest } from "../driver-request/revoke-driver-request.mutation";
import {
  DriverCardBody,
  DriverCardButtons,
  DriverCardFooter,
} from "./dispatch-driver-card";
import { EquipmentForm } from "./dispatch-equipment-form";
import { driverName, driverReply } from "./dispatch-row";

type CurrentDriverProps = {
  row: DeliveryListItem;
  organizationId: string;
  name: string;
  view: "driver" | "equipment" | "remove";
  onView: (view: "driver" | "equipment" | "remove") => void;
  onChange: () => void;
  onClose: () => void;
};

const actionRow = "justify-start";

/** Who has the load, how to reach them, and what can be done about it. */
export function CurrentDriver({
  row,
  organizationId,
  name,
  view,
  onView,
  onChange,
  onClose,
}: CurrentDriverProps) {
  const allowed = new Set(row.allowedActions);
  const canRemove = allowed.has("revoke_request") && row.currentRequest;

  return (
    <>
      <DriverHeading name={name} row={row} />
      {view === "equipment" ? (
        <EquipmentForm
          onDone={() => onView("driver")}
          organizationId={organizationId}
          row={row}
        />
      ) : (
        <DriverCardBody>
          <DriverFacts
            onEditEquipment={
              allowed.has("edit") && view === "driver"
                ? () => onView("equipment")
                : null
            }
            row={row}
          />
        </DriverCardBody>
      )}
      {view === "remove" && row.currentRequest ? (
        <RemoveDriver
          name={name}
          onCancel={() => onView("driver")}
          onDone={onClose}
          organizationId={organizationId}
          requestId={row.currentRequest.id}
          row={row}
        />
      ) : null}
      {view === "driver" ? (
        <div className="border-border-soft grid border-t p-1.5">
          {allowed.has("send_request") ? (
            <Button
              className={actionRow}
              onClick={onChange}
              size="sm"
              variant="ghost"
            >
              <ArrowLeftRight aria-hidden="true" data-icon="inline-start" />
              Change driver
            </Button>
          ) : null}
          {row.rosterDriver ? (
            <Button
              nativeButton={false}
              render={
                <Link
                  params={{ rosterDriverId: row.rosterDriver.id }}
                  to="/drivers/$rosterDriverId"
                />
              }
              className={actionRow}
              size="sm"
              variant="ghost"
            >
              <UserRound aria-hidden="true" data-icon="inline-start" />
              Open driver page
            </Button>
          ) : null}
          {canRemove ? (
            <Button
              className={actionRow}
              onClick={() => onView("remove")}
              size="sm"
              variant="ghost"
            >
              <UserRoundX aria-hidden="true" data-icon="inline-start" />
              {removeLabel(row)}
            </Button>
          ) : null}
        </div>
      ) : null}
    </>
  );
}

/** An accepted load is taken back; an unanswered request is withdrawn. */
function removeLabel(row: DeliveryListItem) {
  return row.currentRequest?.state === "accepted"
    ? "Take off this load"
    : "Withdraw request";
}

type DriverState = { label: string; tone: StatusDotTone };

/** Where the driver stands with the load, in the colour the row uses. */
function driverState(row: DeliveryListItem): DriverState {
  const reply = driverReply(row);

  if (reply === "expired") {
    return { label: "Request expired", tone: "late" };
  }

  if (reply === "awaiting") {
    return { label: "Waiting for their answer", tone: "at-risk" };
  }

  return { label: "On this load", tone: "on-time" };
}

type DriverHeadingProps = { row: DeliveryListItem; name: string };

function DriverHeading({ row, name }: DriverHeadingProps) {
  const state = driverState(row);

  return (
    <div className="border-border-soft flex items-center gap-3 border-b px-4 py-3">
      <span
        aria-hidden="true"
        className="bg-accent text-muted-foreground inline-grid size-9 shrink-0 place-items-center rounded-full text-xs font-semibold"
      >
        {getInitials(name)}
      </span>
      <div className="grid min-w-0 gap-0.5">
        <PopoverTitle
          render={
            <p className="text-control truncate font-semibold" title={name} />
          }
        >
          {name}
        </PopoverTitle>
        <p className="text-muted-foreground flex min-w-0 items-center gap-1.5 text-xs">
          <StatusDot tone={state.tone} />
          <span className="truncate">
            {state.label} · {row.carrier ? row.carrier.name : "Your driver"}
          </span>
        </p>
      </div>
    </div>
  );
}

type DriverFactsProps = {
  row: DeliveryListItem;
  /** Null when this person may not change the load. */
  onEditEquipment: (() => void) | null;
};

/** The truck and trailer on the load, and how to reach the driver. */
function DriverFacts({ row, onEditEquipment }: DriverFactsProps) {
  const request = row.currentRequest;

  // The email is the name when nothing better is known: not shown twice.
  const email =
    request && driverName(row) !== request.email ? request.email : null;

  return (
    <dl className="grid grid-cols-[4.5rem_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2">
      <dt className="text-muted-foreground">Truck</dt>
      <dd className="font-mono">{row.truckNumber ?? "—"}</dd>
      <dd className="row-span-2 self-start">
        {onEditEquipment ? (
          <button
            aria-label="Change the truck and trailer"
            className="text-primary-text text-control focus-visible:ring-ring/40 rounded-sm font-medium outline-none hover:underline focus-visible:ring-2"
            onClick={onEditEquipment}
            type="button"
          >
            Edit
          </button>
        ) : null}
      </dd>
      <dt className="text-muted-foreground">Trailer</dt>
      <dd className="font-mono">{row.trailerNumber ?? "—"}</dd>
      {request?.driverPhone ? (
        <>
          <dt className="text-muted-foreground">Phone</dt>
          <dd className="col-span-2">
            <a
              className="text-primary-text underline-offset-4 hover:underline"
              href={`tel:${request.driverPhone}`}
            >
              {request.driverPhone}
            </a>
          </dd>
        </>
      ) : null}
      {email ? (
        <>
          <dt className="text-muted-foreground">Email</dt>
          <dd className="col-span-2 truncate" title={email}>
            <a
              className="text-primary-text underline-offset-4 hover:underline"
              href={`mailto:${email}`}
            >
              {email}
            </a>
          </dd>
        </>
      ) : null}
    </dl>
  );
}

type RemoveDriverProps = {
  row: DeliveryListItem;
  organizationId: string;
  requestId: string;
  name: string;
  onCancel: () => void;
  onDone: () => void;
};

function RemoveDriver({
  row,
  organizationId,
  requestId,
  name,
  onCancel,
  onDone,
}: RemoveDriverProps) {
  const revoke = useRevokeDriverRequest(organizationId, row.id);
  const accepted = row.currentRequest?.state === "accepted";

  return (
    <DriverCardFooter>
      <p className="text-sm text-pretty">
        {accepted ? "Take " : "Withdraw the request to "}
        <span className="font-medium">{name}</span>
        {accepted ? " off " : " for "}
        <span className="font-mono">{row.loadNumber}</span>? The load will need
        a driver again.
      </p>
      <DriverCardButtons>
        <Button
          disabled={revoke.isPending}
          onClick={onCancel}
          size="sm"
          variant="outline"
        >
          Cancel
        </Button>
        <AppButton
          isLoading={revoke.isPending}
          onClick={() => revoke.mutate(requestId, { onSuccess: onDone })}
          size="sm"
          variant="destructive"
        >
          {removeLabel(row)}
        </AppButton>
      </DriverCardButtons>
    </DriverCardFooter>
  );
}
