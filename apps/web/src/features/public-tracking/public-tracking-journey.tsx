import { Fragment } from "react";
import type { ReactNode } from "react";

import {
  JourneySteps,
  StepDot,
  StepMarker,
  StepRailLine,
} from "@/components/app/journey-steps";
import type {
  JourneyStep,
  StepMarkerState,
} from "@/components/app/journey-steps";
import { Card } from "@/components/ui/card";
import { formatTimeInZone } from "@/lib/date-formatting";

import {
  formatStopMoment,
  formatStopPlace,
  formatStopWindow,
} from "./public-tracking-format";
import { describeJourney } from "./public-tracking-progress";
import type {
  JourneyStepState,
  PublicStop,
  PublicTracking,
  TrackingProgress,
} from "./public-tracking-progress";

type PublicTrackingJourneyProps = {
  tracking: PublicTracking;
  progress: TrackingProgress;
};

/** The three steps, then every stop with what has happened there. */
export function PublicTrackingJourney({
  tracking,
  progress,
}: PublicTrackingJourneyProps) {
  return (
    <Card variant="panel">
      <div className="flex flex-col gap-4.5 px-4 pt-5.5 pb-6 sm:px-6">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h2 className="text-base font-semibold">Journey</h2>
          <p className="text-muted-foreground text-sm">
            Times are local to each stop
          </p>
        </div>
        <JourneySteps
          aria-label="Shipment progress"
          className="border-border border-b pt-1 pb-4.5"
          steps={journeySteps(tracking, progress)}
        />
        <StopTimeline progress={progress} tracking={tracking} />
      </div>
    </Card>
  );
}

function journeySteps(
  tracking: PublicTracking,
  progress: TrackingProgress
): JourneyStep[] {
  const journey = describeJourney(tracking, progress);
  const { generatedAt, stops } = tracking;
  const firstPickup = stops.find((stop) => stop.type === "pickup");
  const finalStop = stops.at(-1);
  const late = progress.phase === "late";

  const markerState = (state: JourneyStepState): StepMarkerState => {
    if (state === "current" && late) {
      return "late";
    }

    return state;
  };

  const pickedUpDetail = () => {
    const lastPickup = stops.findLast((stop) => stop.type === "pickup");

    if (journey.pickedUpAt && lastPickup) {
      return formatStopMoment(journey.pickedUpAt, lastPickup, generatedAt);
    }

    return firstPickup ? formatStopWindow(firstPickup, generatedAt) : null;
  };

  const onTheRoadDetail = () => {
    if (journey.onTheRoad !== "current") {
      return null;
    }

    if (late) {
      return "Running late";
    }

    return "In progress";
  };

  const deliveredDetail = () => {
    if (
      progress.phase === "delivered" &&
      progress.finalStop &&
      progress.deliveredAt
    ) {
      return formatStopMoment(
        progress.deliveredAt,
        progress.finalStop,
        generatedAt
      );
    }

    return finalStop ? formatStopWindow(finalStop, generatedAt) : null;
  };

  return [
    {
      detail: pickedUpDetail(),
      label: journey.pickedUp === "done" ? "Picked up" : "Pickup",
      state: markerState(journey.pickedUp),
    },
    {
      detail: onTheRoadDetail(),
      label: "On the road",
      state: markerState(journey.onTheRoad),
    },
    {
      detail: deliveredDetail(),
      label: "Delivered",
      state: markerState(journey.delivered),
    },
  ];
}

type StopTimelineProps = {
  tracking: PublicTracking;
  progress: TrackingProgress;
};

function StopTimeline({ tracking, progress }: StopTimelineProps) {
  const { stops, position, generatedAt } = tracking;

  if (stops.length === 0) {
    return (
      <p className="text-muted-foreground text-sm">
        Stops have not been planned yet.
      </p>
    );
  }

  const nextStop =
    progress.phase === "awaiting-pickup" ||
    progress.phase === "on-the-way" ||
    progress.phase === "late"
      ? progress.nextStop
      : null;

  // The truck is between stops only after it has left one.
  const onTheRoad =
    progress.phase === "on-the-way" ||
    (progress.phase === "late" && progress.leg === "on-the-road");

  return (
    <ol aria-label="Stops">
      {stops.map((stop, index) => {
        const isNext = stop === nextStop;
        const isLast = index === stops.length - 1;

        return (
          <Fragment key={`${index}-${stop.type}`}>
            {isNext && onTheRoad ? (
              <OnTheRoadRow
                late={progress.phase === "late"}
                hasPosition={position !== null}
              />
            ) : null}
            <TimelineRow
              isLast={isLast}
              lineDone={stop.departedAt !== null}
              marker={
                <StepMarker
                  className="-mt-px"
                  number={index + 1}
                  state={stopMarkerState(stop, isNext, progress)}
                />
              }
            >
              <StopDetails
                generatedAt={generatedAt}
                late={isNext && progress.phase === "late"}
                stop={stop}
              />
            </TimelineRow>
          </Fragment>
        );
      })}
    </ol>
  );
}

function stopMarkerState(
  stop: PublicStop,
  isNext: boolean,
  progress: TrackingProgress
): StepMarkerState {
  if (stop.departedAt || progress.phase === "delivered") {
    return "done";
  }

  if (stop.arrivedAt) {
    return progress.phase === "at-stop" && progress.arrivedLate
      ? "late"
      : "current";
  }

  if (isNext) {
    return progress.phase === "late" ? "late" : "current";
  }

  return "upcoming";
}

type TimelineRowProps = {
  marker: ReactNode;
  /** Solid line down to the next row once this stretch is behind. */
  lineDone: boolean;
  isLast: boolean;
  children: ReactNode;
};

function TimelineRow({ marker, lineDone, isLast, children }: TimelineRowProps) {
  return (
    <li className="flex gap-3.5">
      <div
        aria-hidden="true"
        className="flex w-6 flex-none flex-col items-center"
      >
        {marker}
        {isLast ? null : <StepRailLine className="mt-1" done={lineDone} />}
      </div>
      <div className={isLast ? "min-w-0 flex-1" : "min-w-0 flex-1 pb-6.5"}>
        {children}
      </div>
    </li>
  );
}

type OnTheRoadRowProps = {
  late: boolean;
  hasPosition: boolean;
};

/** The truck between stops. Its position is rounded, and says so. */
function OnTheRoadRow({ late, hasPosition }: OnTheRoadRowProps) {
  return (
    <TimelineRow
      isLast={false}
      lineDone={false}
      marker={<StepDot className="mt-1" state={late ? "late" : "current"} />}
    >
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-sm font-medium">On the road</p>
        <span className="text-muted-foreground text-xs">Now</span>
      </div>
      <p className="text-muted-foreground text-control">
        {hasPosition
          ? "Approximate position, rounded for privacy"
          : "No position shared yet"}
      </p>
    </TimelineRow>
  );
}

type StopDetailsProps = {
  stop: PublicStop;
  generatedAt: string;
  late: boolean;
};

function StopDetails({ stop, generatedAt, late }: StopDetailsProps) {
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-base font-semibold">{formatStopPlace(stop)}</h3>
      <p className="text-muted-foreground text-menu">
        {stopSummary(stop, generatedAt)}
      </p>
      {stop.arrivedAt ? (
        <dl className="mt-1 flex gap-7">
          <StopTime label="Arrived" stop={stop} value={stop.arrivedAt} />
          {stop.departedAt ? (
            <StopTime label="Left" stop={stop} value={stop.departedAt} />
          ) : null}
        </dl>
      ) : null}
      {late ? (
        <p className="bg-wash border-border text-control mt-1 rounded-lg border px-3 py-2.5">
          The window was {formatStopWindow(stop, generatedAt)}. The truck has
          not arrived yet.
        </p>
      ) : null}
    </div>
  );
}

/**
 * "Picked up · Today 6:05 AM" once done, "Delivery · Today 8:30–10:30 AM"
 * while the stop is still ahead.
 */
function stopSummary(stop: PublicStop, generatedAt: string) {
  const kind = stop.type === "pickup" ? "Pickup" : "Delivery";

  if (stop.departedAt) {
    const done = stop.type === "pickup" ? "Picked up" : "Delivered";

    return `${done} · ${formatStopMoment(stop.departedAt, stop, generatedAt)}`;
  }

  if (stop.arrivedAt) {
    return `${kind} · arrived ${formatStopMoment(stop.arrivedAt, stop, generatedAt)}`;
  }

  return `${kind} · ${formatStopWindow(stop, generatedAt)}`;
}

type StopTimeProps = { label: string; value: string; stop: PublicStop };

function StopTime({ label, value, stop }: StopTimeProps) {
  return (
    <div>
      <dt className="text-muted-foreground text-xs">{label}</dt>
      <dd className="font-mono text-sm font-medium">
        {formatTimeInZone(value, stop.timeZone)}
      </dd>
    </div>
  );
}
