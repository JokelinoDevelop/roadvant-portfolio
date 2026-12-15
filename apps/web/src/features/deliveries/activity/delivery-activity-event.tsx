import { Link } from "@tanstack/react-router";
import {
  LocateFixed,
  BadgeDollarSign,
  Container,
  Copy,
  FileText,
  Link2,
  Mail,
  MailWarning,
  MapPin,
  ReceiptText,
  Truck,
  MessageCircleQuestion,
  UserRound,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useState } from "react";
import type { ReactNode } from "react";

import { OrganizationDateTime } from "@/components/app/organization-time";
import { useOrganizationTimeZone } from "@/features/organizations/use-organization-time-zone";
import { formatDateTimeInZone, formatTimeInZone } from "@/lib/date-formatting";
import { cn } from "@/lib/utils";

import type { DeliveryActivityEvent, DeliveryStop } from "../deliveries.types";
import { DOCUMENT_KIND_LABELS } from "../documents/document-labels";
import { formatStopDateTime } from "../stops/stop-clock";
import { AccessorialEventDetails } from "./accessorial-event-details";
import { activityLook } from "./activity-look";
import type { ActivityTone } from "./activity-look";
import { AssignmentEventDetails } from "./assignment-event-details";
import { CheckInEventDetails } from "./check-in-event-details";

const requestLabels = {
  sent: "Driver request sent",
  assigned: "Driver assigned",
  accepted: "Driver request accepted",
  declined: "Driver request declined",
  revoked: "Driver request revoked",
} satisfies Record<
  Extract<DeliveryActivityEvent, { kind: "driver_request" }>["action"],
  string
>;

const emailLabels = new Map([
  ["queued", "Email queued"],
  ["sending", "Email sending"],
  ["sent", "Email sent"],
  ["failed", "Email failed"],
  ["suppressed", "Email suppressed"],
]);

const trackingEndLabels = new Map([
  ["driver_stop", "Driver stopped tracking"],
  ["completed", "Load completed"],
  ["driver_cancellation", "Driver cancelled the assignment"],
  ["broker_action", "Dispatch ended the assignment or the load"],
  ["startup_failure", "Tracking could not start on the device"],
  ["authentication_loss", "Driver signed out or authentication expired"],
  ["permission_loss", "Location permission was lost"],
  ["collection_failure", "Location recording stopped on the device"],
  ["device_recovery", "Tracking session recovered from another device"],
]);

const trackingLinkLabels = {
  created: "Tracking link created",
  emailed: "Tracking link emailed",
  revoked: "Tracking link revoked",
} satisfies Record<
  Extract<DeliveryActivityEvent, { kind: "tracking_link" }>["action"],
  string
>;

const eventIcons = {
  accessorial: ReceiptText,
  carrier: Container,
  carrier_rate: BadgeDollarSign,
  equipment_numbers: Truck,
  document: FileText,
  duplicated: Copy,
  tracking_link: Link2,
  milestone: MapPin,
  stop_visit: LocateFixed,
  tracking: MapPin,
  driver_progress: UserRound,
  check_in: MessageCircleQuestion,
  email_dispatch: Mail,
  customer_notice: MailWarning,
  cancellation_email: Mail,
  driver_request: UserRound,
};

type DeliveryActivityEventRowProps = {
  event: DeliveryActivityEvent;
  stops: DeliveryStop[];
};

export function DeliveryActivityEventRow({
  event,
  stops,
}: DeliveryActivityEventRowProps) {
  const { tone, minor } = activityLook(event);

  return (
    <ActivityRow
      icon={eventIcons[event.kind]}
      minor={minor}
      time={event.occurredAt}
      tone={tone}
    >
      <EventDetails event={event} stops={stops} />
    </ActivityRow>
  );
}

const toneClasses: Record<ActivityTone, string> = {
  good: "bg-success-soft text-success-text",
  milestone: "bg-foreground text-background",
  plain: "bg-muted text-muted-foreground",
  problem: "bg-warning-soft text-warning-text",
};

type ActivityRowProps = {
  icon: LucideIcon;
  tone: ActivityTone;
  minor: boolean;
  /** When it happened; the day is the heading the row sits under. */
  time: string;
  children: ReactNode;
};

/**
 * One line of the activity list: a tinted icon on the thread that joins the
 * day's events, what happened, and its time. Housekeeping is a small dot
 * with quiet text, so what moved the load is what the eye lands on.
 */
function ActivityRow({
  icon: Icon,
  tone,
  minor,
  time,
  children,
}: ActivityRowProps) {
  const timeZone = useOrganizationTimeZone();

  return (
    <li className="group/event relative grid grid-cols-[1.75rem_minmax(0,1fr)_auto] items-start gap-x-3 pb-4 last:pb-0">
      {/* The thread joining this event to the next one. */}
      <span
        aria-hidden="true"
        className="bg-border absolute top-0 bottom-0 left-3.5 w-px -translate-x-1/2 group-last/event:hidden"
      />
      <span className="bg-card relative flex h-7 items-center justify-center">
        {minor ? (
          <span className="bg-mark-off size-2 rounded-full" />
        ) : (
          <span
            className={cn(
              "flex size-7 items-center justify-center rounded-full",
              toneClasses[tone]
            )}
          >
            <Icon aria-hidden="true" className="size-3.5" />
          </span>
        )}
      </span>
      <div
        className={cn(
          "text-muted-foreground text-control min-w-0 space-y-0.5 pt-1 wrap-break-word",
          // A quiet row's first line is not a headline.
          minor &&
            "[&>p:first-child]:text-muted-foreground [&>p:first-child]:font-normal"
        )}
      >
        {children}
      </div>
      <time
        className="text-muted-foreground pt-1.5 text-xs whitespace-nowrap tabular-nums"
        dateTime={time}
        title={formatDateTimeInZone(time, timeZone)}
      >
        {formatTimeInZone(time, timeZone)}
      </time>
    </li>
  );
}

type UnansweredCheckInsRowProps = {
  /** The run's check-in events, newest first. */
  events: Extract<DeliveryActivityEvent, { kind: "check_in" }>[];
  unanswered: number;
  stops: DeliveryStop[];
};

/**
 * A run of check-ins nobody answered as one row, with the span it covers;
 * "Show each" lists the asks and the missed replies one by one.
 */
export function UnansweredCheckInsRow({
  events,
  unanswered,
  stops,
}: UnansweredCheckInsRowProps) {
  const [open, setOpen] = useState(false);
  const [newest] = events;
  const oldest = events.at(-1);

  if (!(newest && oldest)) {
    return null;
  }

  return (
    <>
      <ActivityRow
        icon={MessageCircleQuestion}
        minor={false}
        time={newest.occurredAt}
        tone="problem"
      >
        <p className="text-foreground font-medium">
          {unanswered === 1
            ? "1 check-in went unanswered"
            : `${unanswered} check-ins went unanswered`}
        </p>
        <p>
          Since <OrganizationDateTime value={oldest.occurredAt} zone={false} />
        </p>
        <button
          aria-expanded={open}
          className="text-primary-text text-meta rounded-sm font-medium hover:underline focus-visible:underline focus-visible:outline-none"
          onClick={() => setOpen((shown) => !shown)}
          type="button"
        >
          {open ? "Hide each" : "Show each"}
        </button>
      </ActivityRow>
      {open
        ? events.map((event) => (
            <DeliveryActivityEventRow
              event={event}
              key={event.id}
              stops={stops}
            />
          ))
        : null}
    </>
  );
}

type EventDetailsProps = {
  event: DeliveryActivityEvent;
  stops: DeliveryStop[];
};

function EventDetails({ event, stops }: EventDetailsProps) {
  if (event.kind === "driver_request") {
    return (
      <>
        <p className="text-foreground font-medium">
          {requestLabels[event.action]}
        </p>
        <p>{event.email}</p>
      </>
    );
  }

  if (event.kind === "cancellation_email") {
    const labels = {
      sent: "Cancellation email sent",
      failed: "Cancellation email failed",
      unavailable: "Cancellation email unavailable",
    };

    return (
      <>
        <p className="text-foreground font-medium">{labels[event.status]}</p>
        {event.failureSummary ? (
          <p className="text-destructive-text">{event.failureSummary}</p>
        ) : null}
      </>
    );
  }

  if (event.kind === "email_dispatch") {
    return (
      <>
        <p className="text-foreground font-medium">
          {emailLabels.get(event.status) ??
            `Email status: ${event.status.replaceAll("_", " ")}`}
        </p>
        {event.failureSummary ? (
          <p className="text-destructive-text">{event.failureSummary}</p>
        ) : null}
      </>
    );
  }

  if (event.kind === "tracking") {
    return (
      <>
        <p className="text-foreground font-medium">Tracking {event.action}</p>
        {event.reason ? (
          <p>
            {trackingEndLabels.get(event.reason) ?? "Tracking session ended"}
          </p>
        ) : null}
      </>
    );
  }

  if (event.kind === "accessorial") {
    return <AccessorialEventDetails event={event} />;
  }

  if (event.kind === "check_in") {
    return <CheckInEventDetails event={event} />;
  }

  if (isAssignmentEvent(event)) {
    return <AssignmentEventDetails event={event} />;
  }

  if (isRecordEvent(event)) {
    return <RecordEventDetails event={event} />;
  }

  if (event.kind === "customer_notice" || event.kind === "stop_visit") {
    return (
      <StopEventDetails
        event={event}
        stop={stops.find((stop) => stop.id === event.stopId)}
      />
    );
  }

  return (
    <MilestoneEventDetails
      event={event}
      stop={stops.find((stop) => stop.id === event.stopId)}
    />
  );
}

const ASSIGNMENT_KINDS = [
  "carrier",
  "carrier_rate",
  "equipment_numbers",
] as const;

const RECORD_KINDS = [
  "tracking_link",
  "document",
  "duplicated",
  "driver_progress",
] as const;

function isAssignmentEvent(
  event: DeliveryActivityEvent
): event is Extract<
  DeliveryActivityEvent,
  { kind: (typeof ASSIGNMENT_KINDS)[number] }
> {
  return ASSIGNMENT_KINDS.some((kind) => kind === event.kind);
}

function isRecordEvent(
  event: DeliveryActivityEvent
): event is Extract<
  DeliveryActivityEvent,
  { kind: (typeof RECORD_KINDS)[number] }
> {
  return RECORD_KINDS.some((kind) => kind === event.kind);
}

type StopEventDetailsProps = {
  event: Extract<
    DeliveryActivityEvent,
    { kind: "customer_notice" | "stop_visit" }
  >;
  stop: DeliveryStop | undefined;
};

/** Events about one stop that are not milestones: a delay notice, a detected visit. */
function StopEventDetails({ event, stop }: StopEventDetailsProps) {
  return event.kind === "customer_notice" ? (
    <CustomerNoticeEventDetails event={event} stop={stop} />
  ) : (
    <StopVisitEventDetails event={event} stop={stop} />
  );
}

type CustomerNoticeEventDetailsProps = {
  event: Extract<DeliveryActivityEvent, { kind: "customer_notice" }>;
  stop: DeliveryStop | undefined;
};

/** A delay notice emailed to the customer, with the estimate they were given. */
function CustomerNoticeEventDetails({
  event,
  stop,
}: CustomerNoticeEventDetailsProps) {
  return (
    <>
      <p className="text-foreground font-medium">
        Customer told about the delay
      </p>
      <p>
        New ETA <MilestoneTime stop={stop} value={event.etaAt} /> at{" "}
        {event.stopLabel}
      </p>
      <p className="text-xs">Emailed to {event.recipients.join(", ")}</p>
    </>
  );
}

type StopVisitEventDetailsProps = {
  event: Extract<DeliveryActivityEvent, { kind: "stop_visit" }>;
  stop: DeliveryStop | undefined;
};

/** The truck was detected staying at a stop: a location fact, not a recorded milestone. */
function StopVisitEventDetails({ event, stop }: StopVisitEventDetailsProps) {
  return (
    <>
      <p className="text-foreground font-medium">Truck detected at stop</p>
      <p>{event.stopLabel}</p>
      <p className="text-xs">
        Entered the arrival area at{" "}
        <MilestoneTime stop={stop} value={event.enteredAt} />, from the
        driver&apos;s location
      </p>
    </>
  );
}

type MilestoneEventDetailsProps = {
  event: Extract<DeliveryActivityEvent, { kind: "milestone" }>;
  /** Absent once the stop has left the plan; its times then read in the organization's zone. */
  stop: DeliveryStop | undefined;
};

function MilestoneEventDetails({ event, stop }: MilestoneEventDetailsProps) {
  const milestone = event.milestone === "arrival" ? "Arrival" : "Departure";
  let action = "recorded";

  if (event.newValue === null) {
    action = "cleared";
  } else if (event.oldValue !== null) {
    action = "corrected";
  } else if (event.source === "detected") {
    action = "detected automatically";
  }

  return (
    <>
      <p className="text-foreground font-medium">
        {milestone} {action}
      </p>
      <p>{event.stopLabel}</p>
      <dl className="text-muted-foreground space-y-1 text-xs">
        {event.oldValue ? (
          <div>
            <dt className="inline">Previous: </dt>
            <dd className="inline">
              <MilestoneTime stop={stop} value={event.oldValue} />
            </dd>
          </div>
        ) : null}
        <div>
          <dt className="inline">{milestone} time: </dt>
          <dd className="inline">
            {event.newValue ? (
              <MilestoneTime stop={stop} value={event.newValue} />
            ) : (
              "Not recorded"
            )}
          </dd>
        </div>
      </dl>
    </>
  );
}

type RecordEventDetailsProps = {
  event: Extract<
    DeliveryActivityEvent,
    { kind: "tracking_link" | "document" | "duplicated" | "driver_progress" }
  >;
};

/** Things that happened to the delivery's record: links, documents, copies and driver outcomes. */
function RecordEventDetails({ event }: RecordEventDetailsProps) {
  if (event.kind === "tracking_link") {
    return (
      <>
        <p className="text-foreground font-medium">
          {trackingLinkLabels[event.action]}
        </p>
        {event.label ? <p>{event.label}</p> : null}
        {event.email ? <p>{event.email}</p> : null}
      </>
    );
  }

  if (event.kind === "document") {
    return (
      <>
        <p className="text-foreground font-medium">
          {event.action === "uploaded"
            ? "Document uploaded"
            : "Document deleted"}
        </p>
        <p>
          {event.displayName} · {DOCUMENT_KIND_LABELS[event.documentKind]}
        </p>
      </>
    );
  }

  if (event.kind === "duplicated") {
    return (
      <>
        <p className="text-foreground font-medium">Duplicated</p>
        <p>
          From{" "}
          <Link
            className="text-foreground underline-offset-2 hover:underline"
            params={{ id: event.sourceDeliveryId }}
            to="/deliveries/$id"
          >
            {event.sourceLoadNumber}
          </Link>
        </p>
      </>
    );
  }

  return (
    <p className="text-foreground font-medium">
      {event.action === "completed"
        ? "Driver completed delivery"
        : "Driver cancelled assignment"}
    </p>
  );
}

type MilestoneTimeProps = { value: string; stop: DeliveryStop | undefined };

/** A recorded arrival or departure: stop-local, labelled with the stop's zone. */
function MilestoneTime({ value, stop }: MilestoneTimeProps) {
  if (!stop) {
    return <OrganizationDateTime value={value} />;
  }

  return (
    <time dateTime={value}>{formatStopDateTime(value, stop.timeZone)}</time>
  );
}
