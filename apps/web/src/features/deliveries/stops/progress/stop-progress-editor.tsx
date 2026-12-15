import type { FormEvent } from "react";
import { useCallback, useMemo, useState } from "react";

import { useAppForm } from "@/components/form/hooks";

import type { DeliveryDetail, StopMilestoneKind } from "../../deliveries.types";
import {
  validateStopMilestoneTimestamp,
  getCurrentUtcTimestamp,
  areTimestampsSameInstant,
} from "../stop-time";
import {
  createStopProgressFormOptions,
  createStopProgressFormState,
  hasLocalTime,
  resolveStopProgressLocalTime,
} from "./stop-progress-form.options";
import { StopProgressManualField } from "./stop-progress-manual-field";
import { ProgressStatus } from "./stop-progress-status";
import { ProgressTimeEntry } from "./stop-progress-time-entry";
import { useProgressSave } from "./use-progress-save";
import { useStopProgressState } from "./use-stop-progress-state";

type StopProgressFormProps = {
  delivery: DeliveryDetail;
  stopId: string;
  type: StopMilestoneKind;
  onSuccess: () => void;
  onCancel: () => void;
  onPendingChange: (pending: boolean) => void;
  onDirtyChange: (dirty: boolean) => void;
};

export function StopProgressForm({
  delivery,
  stopId,
  type,
  onSuccess,
  onCancel,
  onPendingChange,
  onDirtyChange,
}: StopProgressFormProps) {
  const progressState = useStopProgressState(delivery, stopId, type);

  // oxlint-disable-next-line react/hook-use-state -- Defaults retain the opening timestamp's exact precision.
  const [initialForm] = useState(() =>
    createStopProgressFormState(progressState.openingStop, type, Date.now())
  );

  const { defaultValues: initialValues, originalTime } = initialForm;
  const [nowError, setNowError] = useState<string | null>(null);

  const { isPending, save } = useProgressSave({
    organizationId: delivery.organizationId,
    deliveryId: delivery.id,
    stopId,
    type,
    onSuccess,
    onPendingChange,
  });

  const { canEdit, currentStop } = progressState;

  const resolveManualTime = useCallback(
    (value: string) => {
      // Availability notices explain blocked editing; field errors concern input.
      if (!canEdit || !currentStop || !hasLocalTime(value)) {
        return { instant: null, error: null };
      }

      return resolveStopProgressLocalTime(
        value,
        currentStop,
        type,
        originalTime
      );
    },
    [canEdit, currentStop, type, originalTime]
  );

  const options = useMemo(
    () =>
      createStopProgressFormOptions(
        initialValues,
        (value) => resolveManualTime(value).error
      ),
    [initialValues, resolveManualTime]
  );

  const form = useAppForm({
    ...options,
    listeners: {
      onChange: ({ formApi }) => {
        onDirtyChange(!formApi.state.isDefaultValue);
      },
    },
    onSubmit: async ({ value }) => {
      if (!canEdit || !currentStop || isPending) {
        return;
      }

      let instant: string;

      if (value.entryMode === "now") {
        instant = getCurrentUtcTimestamp();

        const error = validateStopMilestoneTimestamp(
          currentStop,
          type,
          instant
        );

        setNowError(error);

        if (error) {
          return;
        }
      } else {
        const { instant: manualInstant } = resolveManualTime(value.value);

        if (!manualInstant) {
          return;
        }

        instant = manualInstant;
      }

      if (!areTimestampsSameInstant(instant, progressState.selectedValue)) {
        await save(instant);
      }
    },
  });

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    event.stopPropagation();

    if (!isPending && progressState.canEdit) {
      await form.handleSubmit();
    }
  }

  function selectMode(mode: "now" | "manual") {
    if (
      mode === "now" &&
      (!progressState.canEdit || !progressState.currentStop)
    ) {
      return;
    }

    form.setFieldValue("entryMode", mode);
    setNowError(null);
  }

  function reviewCurrentStop() {
    progressState.reviewCurrentStop();
    setNowError(null);
    void form.validateAllFields("change");
  }

  async function clearTimestamp() {
    if (!progressState.canClear || isPending || !progressState.currentStop) {
      return;
    }

    await save(null);
  }

  const status = (
    <ProgressStatus
      progressState={progressState}
      isPending={isPending}
      onReview={reviewCurrentStop}
      type={type}
    />
  );

  return (
    <form className="space-y-5" onSubmit={submit}>
      {/* Form-wide isDefaultValue only includes registered fields. */}
      <form.AppField name="entryMode" children={() => null} />
      <form.Subscribe
        selector={(state) => state.values}
        children={(values) => {
          const { error: validationError, instant: proposedInstant } =
            resolveManualTime(values.value);

          const manualField = (
            <form.AppField
              name="value"
              children={() => (
                <StopProgressManualField
                  disabled={isPending || !progressState.canEdit}
                  title={type === "arrival" ? "Arrival" : "Departure"}
                  type={type}
                  validationError={validationError}
                />
              )}
            />
          );

          return (
            <ProgressTimeEntry
              actions={{
                selectMode,
                cancel: onCancel,
                clear: clearTimestamp,
              }}
              entry={{
                mode: values.entryMode,
                proposedInstant,
                manualField,
                validationError,
                nowError,
              }}
              progressState={progressState}
              isPending={isPending}
              status={status}
              type={type}
            />
          );
        }}
      />
    </form>
  );
}
