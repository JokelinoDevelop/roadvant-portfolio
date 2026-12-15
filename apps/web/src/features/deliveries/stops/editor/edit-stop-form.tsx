import { useMemo, useState } from "react";
import type { FormEvent } from "react";

import { useAppForm } from "@/components/form/hooks";
import { Button } from "@/components/ui/button";
import { DialogFooter } from "@/components/ui/dialog";

import type { DeliveryDetail, DeliveryStop } from "../../deliveries.types";
import { appointmentDayOf } from "./stop-editor-appointment";
import { StopFormFields } from "./stop-form-fields";
import { buildChangedStopFieldsPatch } from "./stop-form-payload";
import {
  buildEditStopDefaultValues,
  createStopFormOptions,
} from "./stop-form.options";
import { useUpdateStop } from "./update-stop.mutation";

export function EditStopForm({
  delivery,
  stop,
  onSuccess,
  onCancel,
  onPendingChange,
  onDirtyChange,
}: {
  delivery: DeliveryDetail;
  stop: DeliveryStop;
  onSuccess: () => void;
  onCancel: () => void;
  onPendingChange: (pending: boolean) => void;
  onDirtyChange: (dirty: boolean) => void;
}) {
  // Capture the saved instants and local values from the same opening snapshot.
  // oxlint-disable-next-line react/hook-use-state -- The editing snapshot stays fixed until this form remounts.
  const [{ initialValues, originalStop }] = useState(() => ({
    initialValues: buildEditStopDefaultValues(stop),
    originalStop: stop,
  }));

  const [appointmentDay, setAppointmentDay] = useState(() =>
    appointmentDayOf(initialValues)
  );

  const activeRequest = delivery.currentRequest?.state;

  const requireAddress =
    activeRequest === "pending" || activeRequest === "accepted";

  const update = useUpdateStop(delivery.organizationId, delivery.id);
  const { isPending } = update;

  // Memoised: `useAppForm` is handed these options on every render, and a
  // rebuilt schema would mean a new validator identity each time.
  const options = useMemo(
    () =>
      createStopFormOptions(initialValues, {
        hasAppointment: appointmentDay !== "",
        originalStop,
        requireAddress,
      }),
    [initialValues, appointmentDay, requireAddress, originalStop]
  );

  const form = useAppForm({
    ...options,
    listeners: {
      onChange: ({ formApi }) => {
        onDirtyChange(!formApi.state.isDefaultValue);
      },
    },
    onSubmit: async ({ value }) => {
      try {
        onPendingChange(true);
        const body = buildChangedStopFieldsPatch(value, initialValues);

        if (body) {
          await update.mutateAsync({ stopId: originalStop.id, body });
        }

        onSuccess();
      } catch {
        // The mutation displays backend errors in a toast. Keep the form intact.
      } finally {
        onPendingChange(false);
      }
    },
  });

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    event.stopPropagation();

    if (!isPending) {
      await form.handleSubmit();
    }
  }

  return (
    <form className="grid gap-5" onSubmit={submit}>
      <StopFormFields
        appointmentDay={appointmentDay}
        customerId={delivery.customer.id}
        form={form}
        organizationId={delivery.organizationId}
        isPending={isPending}
        onAppointmentDayChange={setAppointmentDay}
        initialTimeZone={initialValues.timeZone}
        position={
          stop.coordinates
            ? [stop.coordinates.longitude, stop.coordinates.latitude]
            : null
        }
      />
      {/* Stays in reach while a short window scrolls the form under it. */}
      <DialogFooter className="sticky -bottom-[18px] z-10">
        <Button
          disabled={isPending}
          onClick={onCancel}
          type="button"
          variant="outline"
        >
          Cancel
        </Button>
        <form.AppForm>
          <form.SubmitButton disabled={isPending}>
            Save changes
          </form.SubmitButton>
        </form.AppForm>
      </DialogFooter>
    </form>
  );
}
