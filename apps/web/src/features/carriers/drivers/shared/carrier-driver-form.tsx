import { revalidateLogic } from "@tanstack/react-form";
import type { FormEvent } from "react";

import { useAppForm } from "@/components/form/hooks";
import { Button } from "@/components/ui/button";
import { DialogClose, DialogFooter } from "@/components/ui/dialog";

import { carrierDriverFieldsSchema } from "./carrier-driver-fields-schema";
import type {
  CarrierDriverFieldsPayload,
  CarrierDriverFieldsValues,
} from "./carrier-driver-fields-schema";

type CarrierDriverFormProps = {
  defaultValues: CarrierDriverFieldsValues;
  pending: boolean;
  submitLabel: string;
  onSubmit: (values: CarrierDriverFieldsPayload) => Promise<void>;
};

export function CarrierDriverForm({
  defaultValues,
  pending,
  submitLabel,
  onSubmit,
}: CarrierDriverFormProps) {
  const form = useAppForm({
    defaultValues,
    validationLogic: revalidateLogic({
      mode: "submit",
      modeAfterSubmission: "change",
    }),
    validators: { onDynamic: carrierDriverFieldsSchema },
    onSubmit: async ({ value }) => {
      await onSubmit(carrierDriverFieldsSchema.parse(value));
    },
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    event.stopPropagation();
    void form.handleSubmit();
  }

  return (
    <form className="space-y-4" onSubmit={submit}>
      <fieldset className="space-y-4" disabled={pending}>
        <form.AppField
          name="name"
          children={(field) => (
            <field.TextField autoFocus label="Name" maxLength={200} />
          )}
        />
        <form.AppField
          name="email"
          children={(field) => (
            <field.TextField
              description="Driver requests are sent to this address."
              label="Email"
              type="email"
            />
          )}
        />
        <form.AppField
          name="phone"
          children={(field) => (
            <field.TextField label="Phone" maxLength={100} />
          )}
        />
      </fieldset>
      <DialogFooter>
        <DialogClose
          render={
            <Button disabled={pending} type="button" variant="outline">
              Cancel
            </Button>
          }
        />
        <form.AppForm>
          <form.Subscribe selector={(state) => state.isDefaultValue}>
            {(isDefaultValue) => (
              <form.SubmitButton disabled={pending || isDefaultValue}>
                {submitLabel}
              </form.SubmitButton>
            )}
          </form.Subscribe>
        </form.AppForm>
      </DialogFooter>
    </form>
  );
}
