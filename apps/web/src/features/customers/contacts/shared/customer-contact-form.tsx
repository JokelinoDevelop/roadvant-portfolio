import { revalidateLogic } from "@tanstack/react-form";
import type { FormEvent } from "react";

import { useAppForm } from "@/components/form/hooks";
import { Button } from "@/components/ui/button";
import { DialogClose, DialogFooter } from "@/components/ui/dialog";

import {
  CUSTOMER_CONTACT_ROLES,
  customerContactFieldsSchema,
} from "./customer-contact-fields-schema";
import type {
  CustomerContactFieldsPayload,
  CustomerContactFieldsValues,
} from "./customer-contact-fields-schema";

type CustomerContactFormProps = {
  defaultValues: CustomerContactFieldsValues;
  pending: boolean;
  submitLabel: string;
  onSubmit: (values: CustomerContactFieldsPayload) => Promise<void>;
};

export function CustomerContactForm({
  defaultValues,
  pending,
  submitLabel,
  onSubmit,
}: CustomerContactFormProps) {
  const form = useAppForm({
    defaultValues,
    validationLogic: revalidateLogic({
      mode: "submit",
      modeAfterSubmission: "change",
    }),
    validators: { onDynamic: customerContactFieldsSchema },
    onSubmit: async ({ value }) => {
      await onSubmit(customerContactFieldsSchema.parse(value));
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
        <div className="grid gap-4 sm:grid-cols-2">
          <form.AppField
            name="name"
            children={(field) => (
              <field.TextField autoFocus label="Name" maxLength={200} />
            )}
          />
          <form.AppField
            name="role"
            children={(field) => (
              <field.SelectField
                disabled={pending}
                items={CUSTOMER_CONTACT_ROLES}
                label="Role"
              />
            )}
          />
          <form.AppField
            name="email"
            children={(field) => <field.TextField label="Email" type="email" />}
          />
          <form.AppField
            name="phone"
            children={(field) => (
              <field.TextField label="Phone" maxLength={100} />
            )}
          />
        </div>
        <form.AppField
          name="notes"
          children={(field) => (
            <field.TextareaField
              className="min-h-16"
              label="Notes"
              maxLength={2000}
            />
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
