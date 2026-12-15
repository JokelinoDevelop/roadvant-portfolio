import { useState } from "react";
import type { FormEvent } from "react";

import { useAppForm } from "@/components/form/hooks";
import { FieldError } from "@/components/ui/field";

import { loadNumberConflictMessage } from "../shared/load-number-conflict";
import { duplicateDeliveryFormOptions } from "./duplicate-delivery-form.options";
import { useDuplicateDelivery } from "./duplicate-delivery.mutation";

type DuplicateDeliveryFormProps = {
  organizationId: string;
  sourceDeliveryId: string;
  onDuplicated: () => void;
};

/** Lives inside the dialog content, so each opening starts from a clean form. */
export function DuplicateDeliveryForm({
  organizationId,
  sourceDeliveryId,
  onDuplicated,
}: DuplicateDeliveryFormProps) {
  const { isPending, mutateAsync } = useDuplicateDelivery(
    organizationId,
    sourceDeliveryId
  );

  const [loadNumberConflict, setLoadNumberConflict] = useState<string | null>(
    null
  );

  const form = useAppForm({
    ...duplicateDeliveryFormOptions,
    onSubmit: async ({ value }) => {
      try {
        await mutateAsync(value);
        onDuplicated();
      } catch (error) {
        // The mutation toasts other errors; a taken load number belongs on its field.
        setLoadNumberConflict(
          error instanceof Error ? loadNumberConflictMessage(error) : null
        );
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
      <fieldset disabled={isPending}>
        <form.AppField
          listeners={{ onChange: () => setLoadNumberConflict(null) }}
          name="loadNumber"
          children={(field) => (
            <field.TextField
              autoFocus
              description="Load numbers are unique, so the copy needs its own."
              label="New load number"
            />
          )}
        />
        {loadNumberConflict ? (
          <FieldError className="mt-2">{loadNumberConflict}</FieldError>
        ) : null}
      </fieldset>
      <form.AppForm>
        <form.SubmitButton disabled={isPending}>Duplicate</form.SubmitButton>
      </form.AppForm>
    </form>
  );
}
