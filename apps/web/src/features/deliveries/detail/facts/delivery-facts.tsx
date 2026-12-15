import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Link2 } from "lucide-react";
import type { ReactNode } from "react";

import { CopyButton } from "@/components/app/copy-button";
import {
  FactRow,
  FactsAmount,
  FactsEmpty,
  FactsFootnote,
  FactsLink,
  FactsLinkRow,
  FactsList,
  FactsNote,
  FactsPanel,
  FactsPerson,
  FactsSection,
  MarginBar,
} from "@/components/app/facts-panel";
import { StatusBadge } from "@/components/app/status-badge";
import type { StatusTone } from "@/components/app/status-badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useOrganizationPermission } from "@/features/organizations/organization-permissions";
import { useOrganizationTimeZone } from "@/features/organizations/use-organization-time-zone";
import { formatTimeInZone } from "@/lib/date-formatting";
import { formatMoney } from "@/lib/money";
import { getInitials } from "@/utils/get-initials";

import { DeliveryCheckInPanel } from "../../check-ins/delivery-check-in-panel";
import type { DeliveryDetail } from "../../deliveries.types";
import { trackingLinksQueries } from "../../share-tracking/tracking-links.queries";
import { equipmentTypeLabels } from "../../shared/load-details";
import { MarginValue } from "../../shared/margin-value";
import { requestDriverName } from "../../shared/request-driver-name";
import type { LoadDialogs } from "../load-actions/load-dialogs";

type DeliveryFactsProps = {
  delivery: DeliveryDetail;
  organizationId: string;
  dialogs: LoadDialogs;
  canShareTracking: boolean;
};

/**
 * The load's facts beside its stops, as on every record page: titled
 * sections (driver and equipment, load, money, the customer's tracking
 * link), each with its own Edit that opens a dialog with only its fields.
 * On a page that fits the window the panel scrolls.
 */
export function DeliveryFacts({
  delivery,
  organizationId,
  dialogs,
  canShareTracking,
}: DeliveryFactsProps) {
  const canEdit = delivery.allowedActions.includes("edit");
  const canUpdateRates = useOrganizationPermission({ rate: ["update"] });
  const canEditRates = canEdit && canUpdateRates;
  const reference = delivery.customerReference;
  const freight = freightText(delivery);

  const edit = (
    section: "assignment" | "load" | "rates",
    label: string
  ): ReactNode =>
    canEdit ? (
      <FactsLink
        aria-label={label}
        onClick={() => dialogs.show({ kind: "edit_details", section })}
      >
        Edit
      </FactsLink>
    ) : null;

  return (
    <FactsPanel aria-label="Load details" className="max-h-full">
      <ScrollArea>
        <div className="divide-border-soft flex flex-col divide-y">
          <FactsSection
            action={edit("assignment", "Edit driver and equipment")}
            title="Driver and equipment"
          >
            <DriverFacts
              delivery={delivery}
              dialogs={dialogs}
              organizationId={organizationId}
            />
            {hasEquipment(delivery) ? (
              <FactsList>
                <EquipmentRows delivery={delivery} />
              </FactsList>
            ) : null}
          </FactsSection>
          <FactsSection action={edit("load", "Edit load details")} title="Load">
            <FactsList>
              {reference ? (
                <FactRow label="Customer ref" mono>
                  {reference}
                  <CopyButton label="customer reference" value={reference} />
                </FactRow>
              ) : null}
              {delivery.carrierReference ? (
                <FactRow label="Carrier ref" mono>
                  {delivery.carrierReference}
                  <CopyButton
                    label="carrier reference"
                    value={delivery.carrierReference}
                  />
                </FactRow>
              ) : null}
              {freight ? <FactRow label="Freight">{freight}</FactRow> : null}
            </FactsList>
            {delivery.notes ? <FactsNote>{delivery.notes}</FactsNote> : null}
          </FactsSection>
          <FactsSection
            action={
              canEditRates && delivery.rateCents !== null
                ? edit("rates", "Edit rates")
                : null
            }
            title="Money"
          >
            <MoneyFacts
              delivery={delivery}
              onAdd={
                canEditRates
                  ? () =>
                      dialogs.show({ kind: "edit_details", section: "rates" })
                  : undefined
              }
            />
          </FactsSection>
          {canShareTracking ? (
            <TrackingFacts
              delivery={delivery}
              dialogs={dialogs}
              organizationId={organizationId}
            />
          ) : null}
        </div>
      </ScrollArea>
    </FactsPanel>
  );
}

type DriverFactsProps = {
  delivery: DeliveryDetail;
  organizationId: string;
  dialogs: LoadDialogs;
};

/**
 * Who runs the load: the driver with their request's state, their number to
 * call (or their email), and their check-in. An empty slot starts the
 * driver request.
 */
function DriverFacts({ delivery, organizationId, dialogs }: DriverFactsProps) {
  const request = delivery.currentRequest;
  const canSend = delivery.allowedActions.includes("send_request");

  return request ? (
    <>
      <FactsPerson
        avatar={
          <Avatar size="lg" tone="selected">
            {request.driverImage ? (
              <AvatarImage
                alt={requestDriverName(request, delivery.rosterDriver)}
                src={request.driverImage}
              />
            ) : null}
            <AvatarFallback>
              {getInitials(requestDriverName(request, delivery.rosterDriver))}
            </AvatarFallback>
          </Avatar>
        }
        detail={<DriverContact request={request} />}
        name={<DriverName delivery={delivery} request={request} />}
        status={<RequestStatus delivery={delivery} />}
      />
      {request.state === "accepted" ? null : (
        <p className="text-muted-foreground text-xs">
          Invitation email ·{" "}
          {request.emailStatus
            ? capitalize(request.emailStatus.replaceAll("_", " "))
            : "Not available"}
        </p>
      )}
      <DeliveryCheckInPanel
        delivery={delivery}
        organizationId={organizationId}
      />
    </>
  ) : (
    <FactsEmpty
      detail={
        delivery.rosterDriver
          ? `${delivery.rosterDriver.name} is planned for this load but does not have it yet.`
          : noDriverDetail(canSend)
      }
      onAdd={canSend ? () => dialogs.show({ kind: "send_request" }) : undefined}
      title="No driver assigned"
    />
  );
}

type DriverContactProps = {
  request: NonNullable<DeliveryDetail["currentRequest"]>;
};

/** The driver's number, which calls them; their email without a number. */
function DriverContact({ request }: DriverContactProps) {
  const link = "hover:text-foreground hover:underline";

  return request.driverPhone ? (
    <a className={link} href={`tel:${request.driverPhone}`}>
      {request.driverPhone}
    </a>
  ) : (
    <a className={link} href={`mailto:${request.email}`}>
      {request.email}
    </a>
  );
}

type DriverNameProps = {
  delivery: DeliveryDetail;
  request: NonNullable<DeliveryDetail["currentRequest"]>;
};

/** The driver's name, leading to their page when they are one of ours. */
function DriverName({ delivery, request }: DriverNameProps) {
  const name = requestDriverName(request, delivery.rosterDriver);

  return delivery.rosterDriver ? (
    <Link
      className="hover:underline"
      params={{ rosterDriverId: delivery.rosterDriver.id }}
      to="/drivers/$rosterDriverId"
    >
      {name}
    </Link>
  ) : (
    name
  );
}

/** What the empty slot does, or that nobody has been asked when it does nothing. */
function noDriverDetail(canSend: boolean) {
  return canSend
    ? "Send the load to a driver, who accepts it in the app."
    : "Nobody has been asked to drive it yet.";
}

type RequestBadge = { tone: StatusTone; label: string };

/** The driver's state on the load, from their request. */
function requestBadge(
  delivery: DeliveryDetail,
  request: NonNullable<DeliveryDetail["currentRequest"]>
): RequestBadge {
  if (delivery.status === "completed") {
    return { tone: "neutral", label: "Completed" };
  }

  if (request.expired) {
    return { tone: "late", label: "Expired" };
  }

  // An own driver is put on the load by the office; anyone else accepts it.
  if (request.state === "accepted") {
    return {
      tone: "on-time",
      label: request.assigned ? "Assigned" : "Accepted",
    };
  }

  if (request.state === "pending") {
    return { tone: "at-risk", label: "Waiting to accept" };
  }

  return { tone: "neutral", label: request.state.replaceAll("_", " ") };
}

function RequestStatus({ delivery }: { delivery: DeliveryDetail }) {
  const request = delivery.currentRequest;

  if (!request) {
    return null;
  }

  const status = requestBadge(delivery, request);

  return <StatusBadge tone={status.tone}>{status.label}</StatusBadge>;
}

function hasEquipment(delivery: DeliveryDetail) {
  return Boolean(
    delivery.carrier ||
    delivery.truckNumber ||
    delivery.trailerNumber ||
    delivery.trailerLengthFt !== null ||
    delivery.equipmentType
  );
}

/** The carrier and the equipment that are set, as rows of the facts list. */
function EquipmentRows({ delivery }: { delivery: DeliveryDetail }) {
  const type = [
    delivery.trailerLengthFt === null ? null : `${delivery.trailerLengthFt} ft`,
    delivery.equipmentType
      ? equipmentTypeLabels[delivery.equipmentType].toLowerCase()
      : null,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <>
      {delivery.carrier ? (
        <FactRow label="Carrier">
          <Link
            params={{ carrierId: delivery.carrier.id }}
            to="/carriers/$carrierId"
          >
            {delivery.carrier.name}
          </Link>
        </FactRow>
      ) : null}
      {delivery.truckNumber ? (
        <FactRow label="Truck" mono>
          {delivery.truckNumber}
        </FactRow>
      ) : null}
      {delivery.trailerNumber || type ? (
        <FactRow label="Trailer">
          <span>
            {delivery.trailerNumber ? (
              <span className="font-mono font-normal">
                {delivery.trailerNumber}
              </span>
            ) : null}
            {delivery.trailerNumber && type ? " · " : null}
            {delivery.trailerNumber ? type : capitalize(type)}
          </span>
        </FactRow>
      ) : null}
    </>
  );
}

type MoneyFactsProps = {
  delivery: DeliveryDetail;
  /** Opens the rates dialog; absent for a role or load that cannot edit. */
  onAdd?: () => void;
};

/** What the customer pays, with the cost and margin once the cost is set. */
function MoneyFacts({ delivery, onAdd }: MoneyFactsProps) {
  const { rateCents, carrierRateCents, marginCents } = delivery;

  return (
    <>
      {rateCents === null ? (
        <FactsEmpty
          detail="What the customer pays for this load."
          onAdd={onAdd}
          title="No rate yet"
        />
      ) : (
        <FactsAmount label="Customer pays">
          {formatMoney(rateCents, "USD")}
        </FactsAmount>
      )}
      {rateCents !== null && carrierRateCents !== null ? (
        <>
          <MarginBar costCents={carrierRateCents} revenueCents={rateCents} />
          <FactsFootnote>
            <span>
              {delivery.rosterDriver ? "Driver cost" : "Carrier cost"}{" "}
              <b>{formatMoney(carrierRateCents, "USD")}</b>
            </span>
            {marginCents === null ? null : (
              <span>
                Margin{" "}
                <b>
                  <MarginValue marginCents={marginCents} />
                </b>
                {rateCents
                  ? ` · ${Math.round((marginCents / rateCents) * 100)}%`
                  : ""}
              </span>
            )}
          </FactsFootnote>
        </>
      ) : null}
    </>
  );
}

type TrackingFactsProps = {
  delivery: DeliveryDetail;
  organizationId: string;
  dialogs: LoadDialogs;
};

function TrackingFacts({
  delivery,
  organizationId,
  dialogs,
}: TrackingFactsProps) {
  const timeZone = useOrganizationTimeZone();

  const { data: links } = useQuery(
    trackingLinksQueries.list(organizationId, delivery.id)
  );

  const working = links?.data ?? [];
  const views = working.reduce((sum, link) => sum + link.viewCount, 0);

  const lastViewedAt = working
    .flatMap((link) => (link.lastViewedAt ? [link.lastViewedAt] : []))
    .toSorted()
    .at(-1);

  const closed =
    delivery.status === "completed" || delivery.status === "cancelled";

  // Sharing is the header's button; this section says how a link is doing.
  if (working.length === 0) {
    return null;
  }

  let detail = `${working.length === 1 ? "1 link" : `${working.length} links`} · opened ${views} ${views === 1 ? "time" : "times"}`;

  if (lastViewedAt) {
    detail += ` · last ${formatTimeInZone(lastViewedAt, timeZone)}`;
  }

  return (
    <FactsSection title="Customer tracking">
      <FactsLinkRow
        action={
          <FactsLink onClick={() => dialogs.show({ kind: "share_tracking" })}>
            {closed ? "View" : "Manage"}
          </FactsLink>
        }
        detail={detail}
        icon={<Link2 />}
        title="Live tracking link"
      />
    </FactsSection>
  );
}

/** "26 pallets · 38,200 lb", or null without either. */
function freightText(delivery: DeliveryDetail) {
  const parts = [
    delivery.palletCount === null ? null : `${delivery.palletCount} pallets`,
    delivery.weightLb === null
      ? null
      : `${delivery.weightLb.toLocaleString("en-US")} lb`,
  ].filter(Boolean);

  return parts.length > 0 ? parts.join(" · ") : null;
}

function capitalize(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}
