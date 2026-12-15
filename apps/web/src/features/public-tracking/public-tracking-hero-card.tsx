import type { ReactNode } from "react";

import { AppointmentWindowBar } from "@/components/app/appointment-window-bar";
import type { WindowBarState } from "@/components/app/appointment-window-bar";
import { MapHeroFigure } from "@/components/app/map-hero";
import { Separator } from "@/components/ui/separator";
import { useNow } from "@/hooks/use-now";

import {
  formatSpan,
  formatStopClockName,
  formatStopMoment,
  formatStopPlace,
  formatStopWindow,
} from "./public-tracking-format";
import type {
  PublicStop,
  PublicTracking,
  TrackingProgress,
} from "./public-tracking-progress";
import {
  publicStatusLabels,
  trackingStageLabels,
} from "./public-tracking-status";

const NOW_INTERVAL_MS = 30_000;
/** Further from the window than this, a "Now" tick would squash the bar. */
const NOW_TICK_RANGE_MS = 6 * 60 * 60 * 1000;

type PublicTrackingHeroCardProps = {
  tracking: PublicTracking;
  progress: TrackingProgress;
};

/** The one thing the shipper wants to know now, in the hero's white card. */
export function PublicTrackingHeroCard({
  tracking,
  progress,
}: PublicTrackingHeroCardProps) {
  // Null during SSR and hydration: relative figures read the server's
  // answer time until the browser clock takes over.
  const now = useNow(NOW_INTERVAL_MS);
  const nowMs = now ?? Date.parse(tracking.generatedAt);
  const { generatedAt, organizationName } = tracking;

  // An estimate already behind us says nothing about when the truck arrives.
  const etaAt =
    tracking.etaAt && Date.parse(tracking.etaAt) > nowMs
      ? tracking.etaAt
      : null;

  switch (progress.phase) {
    case "delivered": {
      const { finalStop, deliveredAt, arrivedLate } = progress;

      return (
        <>
          <CardHeading eyebrow="Completed">
            <MapHeroFigure tone="done">Delivered</MapHeroFigure>
            {finalStop && deliveredAt ? (
              <StopTimeLine
                stop={finalStop}
                time={formatStopMoment(deliveredAt, finalStop, generatedAt)}
              />
            ) : null}
          </CardHeading>
          {finalStop?.arrivedAt && arrivedLate !== null ? (
            <>
              <Separator />
              <CardNote>
                Arrived{" "}
                {formatStopMoment(finalStop.arrivedAt, finalStop, generatedAt)},{" "}
                {arrivedLate
                  ? "after the delivery window closed."
                  : "inside the delivery window."}
              </CardNote>
            </>
          ) : null}
        </>
      );
    }

    case "late": {
      return (
        <LateCard
          etaAt={etaAt}
          now={now}
          nowMs={nowMs}
          progress={progress}
          tracking={tracking}
        />
      );
    }

    case "at-stop": {
      const { stop, arrivedLate } = progress;

      return (
        <>
          <CardHeading
            eyebrow={`At ${stopKind(stop).toLowerCase()} in ${formatStopPlace(stop)}`}
          >
            <MapHeroFigure>Arrived</MapHeroFigure>
            {stop.arrivedAt ? (
              <StopTimeLine
                stop={stop}
                time={formatStopMoment(stop.arrivedAt, stop, generatedAt)}
              />
            ) : null}
          </CardHeading>
          <StopWindowBar
            expectedArrival={stop.arrivedAt}
            now={now}
            state={arrivedLate ? "late" : "on-time"}
            stop={stop}
          />
        </>
      );
    }

    case "awaiting-pickup":
    case "on-the-way": {
      const { nextStop } = progress;

      if (!nextStop) {
        return (
          <CardHeading eyebrow={trackingStageLabels["on-the-road"]}>
            <MapHeroFigure>Stops completed</MapHeroFigure>
            <CardNote>
              {organizationName} will close the shipment shortly.
            </CardNote>
          </CardHeading>
        );
      }

      return (
        <>
          <CardHeading eyebrow={stopWindowEyebrow(nextStop)}>
            <MapHeroFigure>{windowFigure(nextStop, nowMs)}</MapHeroFigure>
            <StopTimeLine
              stop={nextStop}
              time={formatStopWindow(nextStop, generatedAt)}
            />
          </CardHeading>
          <StopWindowBar
            expectedArrival={etaAt}
            now={now}
            state="on-time"
            stop={nextStop}
          />
          <ExpectedNote
            etaAt={etaAt}
            generatedAt={generatedAt}
            stop={nextStop}
          />
        </>
      );
    }

    case "planned": {
      const { nextStop, status } = progress;

      return (
        <>
          <CardHeading eyebrow="Not on the road yet">
            <MapHeroFigure>{publicStatusLabels[status]}</MapHeroFigure>
            {nextStop ? (
              <StopTimeLine
                lead={`${stopKind(nextStop)} `}
                stop={nextStop}
                time={formatStopWindow(nextStop, generatedAt)}
              />
            ) : null}
          </CardHeading>
          <CardNote>
            {organizationName} is arranging the truck. This page updates when it
            sets off.
          </CardNote>
        </>
      );
    }

    // The only phase left is "cancelled".
    default: {
      return (
        <CardHeading eyebrow="No longer running">
          <MapHeroFigure>Cancelled</MapHeroFigure>
          <CardNote>
            This shipment was cancelled. Contact {organizationName} with any
            questions.
          </CardNote>
        </CardHeading>
      );
    }
  }
}

type LateCardProps = {
  tracking: PublicTracking;
  progress: Extract<TrackingProgress, { phase: "late" }>;
  /** The new arrival time, when one is known and still ahead. */
  etaAt: string | null;
  now: number | null;
  nowMs: number;
};

/**
 * A stop whose window closed before the truck reached it: the new arrival
 * time when there is one, else how late it is and that the time is being
 * confirmed.
 */
function LateCard({ tracking, progress, etaAt, now, nowMs }: LateCardProps) {
  const { generatedAt, organizationName } = tracking;
  const { nextStop, windowEnd } = progress;

  return (
    <>
      <CardHeading
        eyebrow={
          etaAt
            ? `Running late · new arrival at ${formatStopPlace(nextStop)}`
            : stopWindowEyebrow(nextStop)
        }
      >
        <MapHeroFigure tone="late">
          {etaAt
            ? formatStopMoment(etaAt, nextStop, generatedAt)
            : `${formatSpan(nowMs - Date.parse(windowEnd))} late`}
        </MapHeroFigure>
        <StopTimeLine
          lead="Window was "
          stop={nextStop}
          time={formatStopWindow(nextStop, generatedAt)}
        />
      </CardHeading>
      <StopWindowBar
        expectedArrival={etaAt}
        now={now}
        state="late"
        stop={nextStop}
      />
      {etaAt ? null : (
        <CardNote>
          Running late. {organizationName} is confirming the new arrival time.
        </CardNote>
      )}
    </>
  );
}

type ExpectedNoteProps = {
  stop: PublicStop;
  etaAt: string | null;
  generatedAt: string;
};

/** "Expected Today 3:40 PM." while an arrival estimate is known. */
function ExpectedNote({ stop, etaAt, generatedAt }: ExpectedNoteProps) {
  return etaAt ? (
    <CardNote>Expected {formatStopMoment(etaAt, stop, generatedAt)}.</CardNote>
  ) : null;
}

function stopKind(stop: PublicStop) {
  return stop.type === "pickup" ? "Pickup" : "Delivery";
}

function stopWindowEyebrow(stop: PublicStop) {
  return `${stopKind(stop)} window at ${formatStopPlace(stop)}`;
}

/** "Opens in 3h 20m" before the window, "Open now" inside it. */
function windowFigure(stop: PublicStop, nowMs: number) {
  if (stop.appointmentStart && Date.parse(stop.appointmentStart) > nowMs) {
    return `Opens in ${formatSpan(Date.parse(stop.appointmentStart) - nowMs)}`;
  }

  if (stop.appointmentEnd) {
    return "Open now";
  }

  return "On the way";
}

type CardHeadingProps = { eyebrow: string; children: ReactNode };

function CardHeading({ eyebrow, children }: CardHeadingProps) {
  return (
    <div>
      <p className="text-muted-foreground text-sm font-medium">{eyebrow}</p>
      {children}
    </div>
  );
}

type StopTimeLineProps = {
  stop: PublicStop;
  time: string;
  /** Words before the time, e.g. "Window was ". */
  lead?: string;
};

/** "Today 8:30–10:30 AM · Joliet time" under the big figure. */
function StopTimeLine({ stop, time, lead }: StopTimeLineProps) {
  return (
    <p className="mt-1.5 text-sm">
      <span className="font-medium">
        {lead}
        {time}
      </span>{" "}
      <span className="text-muted-foreground">
        · {formatStopClockName(stop)}
      </span>
    </p>
  );
}

type StopWindowBarProps = {
  stop: PublicStop;
  now: number | null;
  state: WindowBarState;
  expectedArrival?: string | null;
};

/** The window as a bar, when both of its ends are known. */
function StopWindowBar({
  stop,
  now,
  state,
  expectedArrival,
}: StopWindowBarProps) {
  if (!stop.appointmentStart || !stop.appointmentEnd) {
    return null;
  }

  const startMs = Date.parse(stop.appointmentStart);
  const endMs = Date.parse(stop.appointmentEnd);

  const nowNearWindow =
    now !== null &&
    now > startMs - NOW_TICK_RANGE_MS &&
    now < endMs + NOW_TICK_RANGE_MS;

  return (
    <AppointmentWindowBar
      expectedArrival={expectedArrival}
      now={nowNearWindow ? now : null}
      state={state}
      timeZone={stop.timeZone}
      windowEnd={stop.appointmentEnd}
      windowStart={stop.appointmentStart}
    />
  );
}

type CardNoteProps = { children: ReactNode };

function CardNote({ children }: CardNoteProps) {
  return <p className="text-muted-foreground text-control mt-1">{children}</p>;
}
