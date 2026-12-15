import { useMemo, useState } from "react";
import type { FormEvent } from "react";

import { useAppForm } from "@/components/form/hooks";
import { Button } from "@/components/ui/button";
import { DialogFooter } from "@/components/ui/dialog";
import { useOrganizationTimeZone } from "@/features/organizations/use-organization-time-zone";

import type { DeliveryDetail } from "../../deliveries.types";
import { useCreateStop } from "./create-stop.mutation";
import { StopFormFields } from "./stop-form-fields";
import { stopFormValuesToCreateStopPayload } from "./stop-form-payload";
import {
  createStopDefaultValues,
  createStopFormOptions,
} from "./stop-form.options";

export function CreateStopForm({
  delivery,
  onSuccess,
  onCancel,
  onPendingChange,
  onDirtyChange,
}: {
  delivery: DeliveryDetail;
  onSuccess: () => void;
  onCancel: () => void;
  onPendingChange: (pending: boolean) => void;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const [appointmentDay, setAppointmentDay] = useState("");
  const organizationTimeZone = useOrganizationTimeZone();
  const activeRequest = delivery.currentRequest?.state;

  const requireAddress =
    activeRequest === "pending" || activeRequest === "accepted";

  const create = useCreateStop(delivery.organizationId, delivery.id);
  const { isPending } = create;

  // Memoised: `useAppForm` is handed these options on every render, and a
  // rebuilt schema would mean a new validator identity each time.
  const options = useMemo(
    () =>
      createStopFormOptions(
        // Observed in the organization's zone until a place brings its own.
        { ...createStopDefaultValues, timeZone: organizationTimeZone },
        { hasAppointment: appointmentDay !== "", requireAddress }
      ),
    [appointmentDay, organizationTimeZone, requireAddress]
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
        await create.mutateAsync(stopFormValuesToCreateStopPayload(value));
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
        initialTimeZone={organizationTimeZone}
        position={null}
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
          <form.SubmitButton disabled={isPending}>Add stop</form.SubmitButton>
        </form.AppForm>
      </DialogFooter>
    </form>
  );
}
