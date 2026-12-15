import { revalidateLogic } from "@tanstack/react-form";
import type { FormEvent } from "react";

import { useAppForm } from "@/components/form/hooks";
import { Button } from "@/components/ui/button";
import { DialogClose, DialogFooter } from "@/components/ui/dialog";
import { useOrganizationPermission } from "@/features/organizations/organization-permissions";

import { carrierFieldsSchema } from "./carrier-fields-schema";
import type {
  CarrierFieldsPayload,
  CarrierFieldsValues,
} from "./carrier-fields-schema";

/** One part of a carrier's profile, edited on its own from its page. */
export type CarrierFormSection = "authority" | "contact" | "notes" | "terms";

type CarrierFormProps = {
  /**
   * Shows only this part's fields. The rest of the profile is sent as it
   * was given, so saving one part never changes another. Without it the
   * form holds what a carrier needs to exist: name, numbers and who to
   * call; emails, notes and detention terms are added from its page.
   */
  section?: CarrierFormSection;
  defaultValues: CarrierFieldsValues;
  pending: boolean;
  submitLabel: string;
  /** Without the detention terms for a role that may not set rates. */
  onSubmit: (values: CarrierFormSubmission) => Promise<void>;
};

type CarrierTerms = "detentionFreeMinutes" | "detentionRateCents";

export type CarrierFormSubmission = Omit<CarrierFieldsPayload, CarrierTerms> &
  Partial<Pick<CarrierFieldsPayload, CarrierTerms>>;

export function CarrierForm({
  section,
  defaultValues,
  pending,
  submitLabel,
  onSubmit,
}: CarrierFormProps) {
  // Detention terms are carrier pay: a role that may not set rates neither
  // sees nor sends them, since the API refuses a body that carries them.
  const canSetTerms = useOrganizationPermission({ rate: ["update"] });

  const form = useAppForm({
    defaultValues,
    validationLogic: revalidateLogic({
      mode: "submit",
      modeAfterSubmission: "change",
    }),
    validators: { onDynamic: carrierFieldsSchema },
    onSubmit: async ({ value }) => {
      const { detentionFreeMinutes, detentionRateCents, ...fields } =
        carrierFieldsSchema.parse(value);

      await onSubmit(
        canSetTerms
          ? { ...fields, detentionFreeMinutes, detentionRateCents }
          : fields
      );
    },
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    event.stopPropagation();
    void form.handleSubmit();
  }

  const authority = (
    <div className="grid gap-4 sm:grid-cols-2">
      <form.AppField
        name="mcNumber"
        children={(field) => (
          <field.TextField
            autoFocus={section === "authority"}
            label="MC number"
            maxLength={30}
            placeholder="MC-123456"
          />
        )}
      />
      <form.AppField
        name="dotNumber"
        children={(field) => (
          <field.TextField
            label="DOT number"
            maxLength={30}
            placeholder="1234567"
          />
        )}
      />
    </div>
  );

  const contactPerson = (
    <>
      <form.AppField
        name="contactName"
        children={(field) => (
          <field.TextField
            autoFocus={section === "contact"}
            label="Name"
            maxLength={200}
          />
        )}
      />
      <form.AppField
        name="contactPhone"
        children={(field) => (
          <field.TextField label="Phone" maxLength={100} type="tel" />
        )}
      />
    </>
  );

  const contact = (
    <div className="grid gap-4 sm:grid-cols-2">
      {contactPerson}
      <form.AppField
        name="contactEmail"
        children={(field) => <field.TextField label="Email" type="email" />}
      />
      <form.AppField
        name="dispatchEmail"
        children={(field) => (
          <field.TextField
            description="Their dispatch desk's shared inbox."
            label="Dispatch email"
            type="email"
          />
        )}
      />
    </div>
  );

  const notes = (
    <form.AppField
      name="notes"
      children={(field) => (
        <field.TextareaField
          autoFocus
          className="min-h-24"
          label="Notes"
          maxLength={5000}
        />
      )}
    />
  );

  const terms = (
    <fieldset className="grid gap-4 sm:grid-cols-2">
      {/* The dialog's title already says what these are. */}
      <legend className="sr-only">Detention owed to the carrier</legend>
      <form.AppField
        name="detentionFreeMinutes"
        children={(field) => (
          <field.TextField
            autoFocus
            iconRight={<span className="text-muted-foreground">minutes</span>}
            inputMode="numeric"
            label="Free time"
            placeholder="Same as customer"
          />
        )}
      />
      <form.AppField
        name="detentionRate"
        children={(field) => (
          <field.TextField
            description="Per hour after free time."
            inputMode="decimal"
            label="Hourly rate"
            placeholder="Same as customer"
          />
        )}
      />
    </fieldset>
  );

  const sections = { authority, contact, notes, terms };

  return (
    <form className="space-y-4" onSubmit={submit}>
      <fieldset className="space-y-4" disabled={pending}>
        {section ? (
          sections[section]
        ) : (
          <>
            <form.AppField
              name="name"
              children={(field) => (
                <field.TextField
                  autoFocus
                  label="Carrier name"
                  maxLength={200}
                />
              )}
            />
            {authority}
            <fieldset className="grid gap-4 sm:grid-cols-2">
              <legend className="mb-1 text-sm font-medium">
                Primary contact
              </legend>
              {contactPerson}
            </fieldset>
          </>
        )}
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
