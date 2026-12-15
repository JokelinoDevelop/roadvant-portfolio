import type { StopMilestoneKind } from "../../deliveries.types";
import {
  ProgressAvailability,
  StopProgressChangedNotice,
  ProgressRevalidationNotice,
  ProgressSummary,
} from "./stop-progress-display";
import type { useStopProgressState } from "./use-stop-progress-state";

type ProgressStatusState = Pick<
  ReturnType<typeof useStopProgressState>,
  | "currentStop"
  | "selectedValue"
  | "openingValue"
  | "siblingValue"
  | "timeZone"
  | "stopChanged"
  | "isFetching"
  | "retryRefresh"
  | "needsFreshDetail"
  | "canRecord"
  | "timeZoneIsValid"
>;

type ProgressStatusProps = {
  progressState: ProgressStatusState;
  type: StopMilestoneKind;
  isPending: boolean;
  onReview: () => void;
};

export function ProgressStatus({
  progressState,
  type,
  isPending,
  onReview,
}: ProgressStatusProps) {
  return (
    <>
      <ProgressSummary
        currentStop={progressState.currentStop}
        currentValue={
          progressState.currentStop
            ? progressState.selectedValue
            : progressState.openingValue
        }
        siblingValue={progressState.siblingValue}
        timeZone={progressState.timeZone}
        type={type}
      />
      <StopProgressChangedNotice
        stopChanged={progressState.stopChanged}
        isPending={isPending}
        onReview={onReview}
        timeZone={progressState.timeZone}
      />
      <ProgressRevalidationNotice
        isFetching={progressState.isFetching}
        onRetry={() => {
          progressState.retryRefresh();
        }}
        show={progressState.needsFreshDetail}
      />
      <ProgressAvailability
        canRecord={progressState.canRecord}
        currentStop={progressState.currentStop}
        timeZone={progressState.timeZone}
        timeZoneIsValid={progressState.timeZoneIsValid}
      />
    </>
  );
}
