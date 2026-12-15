import type { FormEvent } from "react";
import { useState } from "react";

import { useAppForm } from "@/components/form/hooks";
import { Button } from "@/components/ui/button";
import { DialogClose, DialogFooter } from "@/components/ui/dialog";
import { moneyInputToCents } from "@/lib/money";

import type { Accessorial } from "../accessorials.queries";
import { adjustAccessorialFormOptions } from "./adjust-accessorial-form.options";
import { useAdjustAccessorial } from "./adjust-accessorial.mutation";

type AdjustAccessorialFormProps = {
  accessorial: Accessorial;
  deliveryId: string;
  organizationId: string;
  onSuccess: () => void;
};

/** Billable minutes (detention) or amount (lumper), and the required reason. */
export function AdjustAccessorialForm({
  accessorial,
  deliveryId,
  organizationId,
  onSuccess,
}: AdjustAccessorialFormProps) {
  const byMinutes = accessorial.kind === "detention";
  // oxlint-disable-next-line react/hook-use-state -- The baseline is captured once and never updated.
  const [options] = useState(() => adjustAccessorialFormOptions(accessorial));

  const { isPending, mutateAsync } = useAdjustAccessorial(
    organizationId,
    deliveryId
  );

  const form = useAppForm({
    ...options,
    onSubmit: async ({ value }) => {
      const note = value.note.trim();

      const body = byMinutes
        ? { minutes: Number(value.value), note }
        : { amountCents: moneyInputToCents(value.value) ?? 0, note };

      try {
        await mutateAsync({ accessorialId: accessorial.id, body });
        onSuccess();
      } catch {
        // The mutation owns the error toast; keep the draft.
      }
    },
  });

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    event.stopPropagation();
    void form.handleSubmit();
  }

  return (
    <form className="space-y-4" onSubmit={handleSubmit}>
      <fieldset className="space-y-4" disabled={isPending}>
        <form.AppField
          name="value"
          children={(field) => (
            <field.TextField
              autoFocus
              description={
                byMinutes
                  ? "The amount follows from the rate this charge was calculated with."
                  : undefined
              }
              inputMode={byMinutes ? "numeric" : "decimal"}
              label={
                byMinutes
                  ? "Billable minutes"
                  : `Amount (${accessorial.currency})`
              }
            />
          )}
        />
        <form.AppField
          name="note"
          children={(field) => (
            <field.TextareaField
              label="Reason"
              maxLength={1000}
              placeholder="Receiver's sign-out sheet shows 3h 10m at the dock"
            />
          )}
        />
      </fieldset>
      <DialogFooter>
        <DialogClose
          render={
            <Button disabled={isPending} type="button" variant="outline">
              Cancel
            </Button>
          }
        />
        <form.AppForm>
          <form.SubmitButton disabled={isPending}>
            Save adjustment
          </form.SubmitButton>
        </form.AppForm>
      </DialogFooter>
    </form>
  );
}
