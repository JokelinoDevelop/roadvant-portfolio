import type { ReactNode } from "react";
import { useEffect, useState } from "react";

import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

import type { StopMilestoneKind } from "../../deliveries.types";
import { getCurrentUtcTimestamp, areTimestampsSameInstant } from "../stop-time";
import type { ProgressTimeEntryState } from "./delivery-stop-progress.types";
import { ProgressEditorActions } from "./stop-progress-actions";
import {
  formatStopTimeZoneCityAndAbbreviation,
  ProgressPreview,
} from "./stop-progress-display";

const NOW_REFRESH_MS = 15_000;

type EntryMode = "now" | "manual";

type EntryDisplay = {
  mode: EntryMode;
  proposedInstant: string | null;
  manualField: ReactNode;
  validationError: string | null;
  nowError: string | null;
};

type EntryActions = {
  selectMode: (mode: EntryMode) => void;
  cancel: () => void;
  clear: () => Promise<void>;
};

type ProgressTimeEntryProps = {
  progressState: ProgressTimeEntryState;
  type: StopMilestoneKind;
  entry: EntryDisplay;
  actions: EntryActions;
  isPending: boolean;
  status: ReactNode;
};

export function ProgressTimeEntry({
  progressState,
  type,
  entry,
  actions,
  isPending,
  status,
}: ProgressTimeEntryProps) {
  // Null on the server and first client render keeps hydration consistent.
  const [nowPreview, setNowPreview] = useState<string | null>(null);
  // oxlint-disable-next-line react/hook-use-state -- Fixed for the editor's lifetime.
  const [openedAt] = useState(getCurrentUtcTimestamp);

  useEffect(() => {
    if (entry.mode !== "now") {
      return;
    }

    // oxlint-disable-next-line react/set-state-in-effect -- The clock starts after hydration.
    setNowPreview(getCurrentUtcTimestamp());

    const interval = window.setInterval(
      () => setNowPreview(getCurrentUtcTimestamp()),
      NOW_REFRESH_MS
    );

    return () => window.clearInterval(interval);
  }, [entry.mode]);

  const previewInstant =
    entry.mode === "now" ? nowPreview : entry.proposedInstant;

  const hasChanged =
    previewInstant !== null &&
    !areTimestampsSameInstant(previewInstant, progressState.selectedValue);

  // The zone's name depends on the date (daylight saving): the time being
  // entered, else the one on record, else when the editor opened.
  const zoneInstant = previewInstant ?? progressState.openingValue ?? openedAt;

  return (
    <>
      <fieldset className="space-y-5" disabled={isPending}>
        {status}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-medium">
              {type === "arrival" ? "Arrived at" : "Left at"}
            </h3>
            <span className="text-muted-foreground text-xs">
              {formatStopTimeZoneCityAndAbbreviation(
                progressState.timeZone,
                zoneInstant
              )}
            </span>
          </div>
          <ToggleGroup
            aria-label="Time entry method"
            className="w-full"
            onValueChange={(values) => {
              const [value] = values;

              if (value === "now" || value === "manual") {
                actions.selectMode(value);
              }
            }}
            value={[entry.mode]}
            variant="segmented"
          >
            <ToggleGroupItem
              className="flex-1"
              disabled={!progressState.canEdit}
              value="now"
            >
              Now
            </ToggleGroupItem>
            <ToggleGroupItem
              className="flex-1"
              disabled={!progressState.canEdit}
              value="manual"
            >
              Enter a time
            </ToggleGroupItem>
          </ToggleGroup>
        </div>

        {entry.mode === "manual" ? entry.manualField : null}
        {progressState.timeZoneIsValid && previewInstant ? (
          <ProgressPreview
            appointment={progressState.currentStop ?? null}
            instant={previewInstant}
            isNow={entry.mode === "now"}
            timeZone={progressState.timeZone}
          />
        ) : null}
        {entry.mode === "now" && entry.nowError ? (
          <p className="text-destructive text-sm" role="alert">
            {entry.nowError}
          </p>
        ) : null}
        {type === "arrival" && progressState.currentStop?.departedAt ? (
          <p className="text-muted-foreground text-sm">
            Clear departure first before clearing arrival.
          </p>
        ) : null}
      </fieldset>

      <ProgressEditorActions
        canClear={progressState.canClear}
        canEdit={progressState.canEdit}
        currentStop={progressState.currentStop}
        hasChanged={hasChanged}
        isPending={isPending}
        isNow={entry.mode === "now"}
        onCancel={() => actions.cancel()}
        onClear={() => actions.clear()}
        selectedValue={progressState.selectedValue}
        type={type}
        validationError={
          // A failed current-time submission must remain retryable: the clock
          // or the sibling timestamp may have changed since that attempt.
          entry.mode === "manual" ? entry.validationError : null
        }
      />
    </>
  );
}
