import type { useStopProgressState } from "./use-stop-progress-state";

export type ProgressTimeEntryState = Pick<
  ReturnType<typeof useStopProgressState>,
  | "currentStop"
  | "selectedValue"
  | "openingValue"
  | "timeZone"
  | "timeZoneIsValid"
  | "canEdit"
  | "canClear"
>;
