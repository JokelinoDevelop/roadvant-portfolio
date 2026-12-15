import type { DriverRequestDetailResponseDtoOutput } from "@roadvant/api-client";
import { Check } from "lucide-react-native";
import { useState } from "react";
import { Platform, View } from "react-native";
import Animated, {
  FadeIn,
  FadeOut,
  ReduceMotion,
} from "react-native-reanimated";

import { AppText } from "@/components/ui/app-text";
import { haptics } from "@/lib/motion/haptics";
import { timings } from "@/lib/motion/motion";
import { useThemeColors } from "@/lib/theme-colors";
import { cn } from "@/lib/utils";

import { formatRelativeAppointment } from "../appointments/format-relative-appointment";
import {
  stopAddressLine,
  stopDirectionsUrl,
  stopDisplayAddress,
} from "../delivery/stop-directions";
import { recordedMilestoneLabel } from "../progress/recorded-milestone";
import type { MilestoneSource } from "../progress/recorded-milestone";
import { StopActions } from "./stop-actions";

type DriverStop = DriverRequestDetailResponseDtoOutput["stops"][number] & {
  arrivedAt?: string | null;
  departedAt?: string | null;
  arrivalSource?: MilestoneSource | null;
  departureSource?: MilestoneSource | null;
};

type StopState = "planned" | "done" | "current" | "upcoming";

type StopTimelineProps =
  /** A request the driver is deciding on: the plan only. */
  | { variant: "preview"; stops: DriverStop[]; now: Date }
  /** Accepted work: done, current and upcoming stops with their actions. */
  | {
      variant: "progress";
      stops: DriverStop[];
      now: Date;
      currentStopId: string | null;
    };

/**
 * Every stop in plan order with its day, window, facility and address. In
 * progress, finished stops collapse to their recorded times and the stops
 * still ahead offer directions.
 */
export function StopTimeline(props: StopTimelineProps) {
  const { stops, now } = props;

  if (stops.length === 0) {
    return (
      <AppText className="text-body text-muted-foreground">
        No stops provided.
      </AppText>
    );
  }

  return (
    <View>
      {stops.map((stop, index) => {
        const previous = stops[index - 1];

        return (
          <StopEntry
            key={stop.id}
            stop={stop}
            number={index + 1}
            isLast={index === stops.length - 1}
            now={now}
            state={stopState(props, stop)}
            samePlaceAs={previous && isSamePlace(previous, stop) ? index : null}
          />
        );
      })}
    </View>
  );
}

function stopState(props: StopTimelineProps, stop: DriverStop): StopState {
  if (props.variant === "preview") {
    return "planned";
  }

  if (stop.departedAt) {
    return "done";
  }

  return stop.id === props.currentStopId ? "current" : "upcoming";
}

type StopEntryProps = {
  stop: DriverStop;
  number: number;
  isLast: boolean;
  now: Date;
  state: StopState;
  /** The previous stop's number when this stop is at the same place. */
  samePlaceAs: number | null;
};

function StopEntry({
  stop,
  number,
  isLast,
  now,
  state,
  samePlaceAs,
}: StopEntryProps) {
  const [notesOpen, setNotesOpen] = useState(false);
  const appointment = formatRelativeAppointment(stop, now);
  const address = stopAddressLine(stop);
  const displayAddress = stopDisplayAddress(stop);
  const notes = stopNotes(stop.instructions);
  const kind = stop.type === "pickup" ? "Pickup" : "Drop-off";
  const facility = stop.locationName?.trim() || stop.city?.trim() || kind;
  const isDone = state === "done";
  const showsActions = state === "current" || state === "upcoming";

  const directionsUrl = stopDirectionsUrl(
    stop,
    Platform.OS === "ios" ? "ios" : "android"
  );

  const meta = [kind, appointment?.day, appointment?.zone]
    .filter(Boolean)
    .join(" · ");

  return (
    <View className="flex-row gap-x-3.5">
      <View
        className="w-7 items-center"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <StopMarker number={number} state={state} />
        {isLast ? null : <View className="bg-border my-1.5 w-px flex-1" />}
      </View>
      <View
        className={cn(
          "min-w-0 flex-1 gap-y-2.5",
          isLast ? "pb-2" : "pb-7",
          isDone && "opacity-60"
        )}
      >
        <View className="gap-y-0.5">
          <AppText weight="medium" className="text-meta text-muted-foreground">
            {meta}
            {state === "current" ? " · Now" : ""}
          </AppText>
          <AppText
            accessibilityRole="header"
            tabular
            weight="semibold"
            className={isDone ? "text-body" : "text-title"}
          >
            {appointment ? appointment.window : "Not scheduled"}
          </AppText>
        </View>
        <View className="gap-y-0.5">
          <AppText weight="semibold" className="text-body">
            {facility}
          </AppText>
          <PlaceLine address={displayAddress} samePlaceAs={samePlaceAs} />
        </View>
        <RecordedTimes stop={stop} />
        <StopActions
          facility={facility}
          address={showsActions ? address : null}
          directionsUrl={showsActions ? directionsUrl : null}
          notes={notes}
          notesOpen={notesOpen}
          onToggleNotes={() => {
            haptics.selection();
            setNotesOpen((open) => !open);
          }}
        />
        {notesOpen ? <StopNotes notes={notes} /> : null}
      </View>
    </View>
  );
}

type StopMarkerProps = { number: number; state: StopState };

function StopMarker({ number, state }: StopMarkerProps) {
  const colors = useThemeColors();

  if (state === "done") {
    return (
      <View className="bg-success-muted h-7 w-7 items-center justify-center rounded-full">
        <Check color={colors.success} size={15} strokeWidth={2.6} />
      </View>
    );
  }

  const isOutlined = state === "upcoming";

  return (
    <View
      className={cn(
        "h-7 w-7 items-center justify-center rounded-full",
        isOutlined ? "border-border bg-surface border-2" : "bg-primary"
      )}
    >
      <AppText
        weight="semibold"
        className={cn(
          "text-caption",
          isOutlined ? "text-foreground" : "text-primary-foreground"
        )}
      >
        {number}
      </AppText>
    </View>
  );
}

type PlaceLineProps = { address: string | null; samePlaceAs: number | null };

function PlaceLine({ address, samePlaceAs }: PlaceLineProps) {
  if (samePlaceAs !== null) {
    return (
      <AppText className="text-meta text-muted-foreground">
        Same place as stop {samePlaceAs}
      </AppText>
    );
  }

  if (!address) {
    return null;
  }

  return (
    <AppText numberOfLines={2} className="text-meta text-muted-foreground">
      {address}
    </AppText>
  );
}

type RecordedTimesProps = { stop: DriverStop };

/** What the driver confirmed at this stop, on the stop's clock. */
function RecordedTimes({ stop }: RecordedTimesProps) {
  const events = [
    stop.arrivedAt
      ? recordedMilestoneLabel(
          "arrival",
          stop.arrivedAt,
          stop.arrivalSource,
          stop.timeZone
        )
      : null,
    stop.departedAt
      ? recordedMilestoneLabel(
          "departure",
          stop.departedAt,
          stop.departureSource,
          stop.timeZone
        )
      : null,
  ].filter(Boolean);

  if (events.length === 0) {
    return null;
  }

  return (
    <AppText tabular weight="medium" className="text-meta text-success">
      {events.join(" · ")}
    </AppText>
  );
}

type StopNotesProps = { notes: string[] };

function StopNotes({ notes }: StopNotesProps) {
  return (
    <Animated.View
      entering={FadeIn.duration(timings.base).reduceMotion(ReduceMotion.System)}
      exiting={FadeOut.duration(timings.quick).reduceMotion(
        ReduceMotion.System
      )}
    >
      <View className="bg-raised rounded-panel gap-y-2 p-3">
        {notes.map((note, index) => (
          <AppText key={`${index}-${note}`} selectable className="text-meta">
            {note}
          </AppText>
        ))}
      </View>
    </Animated.View>
  );
}

function isSamePlace(first: DriverStop, second: DriverStop) {
  const address = stopAddressLine(first);

  return (
    address !== null &&
    address === stopAddressLine(second) &&
    first.locationName?.trim() === second.locationName?.trim()
  );
}

/** Instructions split into the separate notes the broker wrote, one per line. */
function stopNotes(instructions: string | null) {
  return (instructions ?? "")
    .split(/\n+/u)
    .map((note) => note.trim())
    .filter(Boolean);
}
