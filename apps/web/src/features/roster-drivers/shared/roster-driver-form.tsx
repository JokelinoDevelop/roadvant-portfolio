import { revalidateLogic } from "@tanstack/react-form";
import { useId } from "react";
import type { FormEvent } from "react";

import { useAppForm } from "@/components/form/hooks";
import { Button } from "@/components/ui/button";
import { DialogClose, DialogFooter } from "@/components/ui/dialog";
import { AddressSearchPicker } from "@/features/deliveries/create-delivery/address-search-picker";

import { rosterDriverFieldsSchema } from "./roster-driver-fields-schema";
import type {
  RosterDriverFieldsPayload,
  RosterDriverFieldsValues,
} from "./roster-driver-fields-schema";

/** One part of a driver's profile, edited on its own from their page. */
export type RosterDriverFormSection =
  | "contact"
  | "equipment"
  | "homeBase"
  | "notes";

type RosterDriverFormProps = {
  /**
   * Shows only this part's fields. The rest of the profile is sent as it
   * was given, so saving one part never changes another. Without it the
   * form holds what a driver needs to exist: name, contact and equipment;
   * home base and notes are added from the driver's page.
   */
  section?: RosterDriverFormSection;
  organizationId: string;
  defaultValues: RosterDriverFieldsValues;
  pending: boolean;
  submitLabel: string;
  onSubmit: (values: RosterDriverFieldsPayload) => Promise<void>;
};

export function RosterDriverForm({
  section,
  organizationId,
  defaultValues,
  pending,
  submitLabel,
  onSubmit,
}: RosterDriverFormProps) {
  const form = useAppForm({
    defaultValues,
    validationLogic: revalidateLogic({
      mode: "submit",
      modeAfterSubmission: "change",
    }),
    validators: { onDynamic: rosterDriverFieldsSchema },
    onSubmit: async ({ value }) => {
      await onSubmit(rosterDriverFieldsSchema.parse(value));
    },
  });

  const homeSearchLabelId = useId();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    event.stopPropagation();
    void form.handleSubmit();
  }

  const contact = (
    <div className="grid gap-4 sm:grid-cols-2">
      <form.AppField
        name="email"
        children={(field) => (
          <field.TextField
            autoFocus={section === "contact"}
            description="Loads are offered to this email in the driver app."
            label="Email"
            type="email"
          />
        )}
      />
      <form.AppField
        name="phone"
        children={(field) => (
          <field.TextField label="Phone" maxLength={100} type="tel" />
        )}
      />
    </div>
  );

  const equipment = (
    <fieldset className="grid gap-4 sm:grid-cols-2">
      {/* Alone in its dialog, the title already says Equipment. */}
      <legend
        className={
          section === "equipment" ? "sr-only" : "mb-1 text-sm font-medium"
        }
      >
        Equipment
      </legend>
      <form.AppField
        name="truckNumber"
        children={(field) => (
          <field.TextField
            autoFocus={section === "equipment"}
            description="Filled in on loads this driver runs."
            label="Truck number"
            maxLength={20}
          />
        )}
      />
      <form.AppField
        name="trailerNumber"
        children={(field) => (
          <field.TextField label="Trailer number" maxLength={20} />
        )}
      />
    </fieldset>
  );

  const homeBase = (
    <fieldset className="grid gap-4 sm:grid-cols-2">
      {/* The dialog's title already says Home base. */}
      <legend className="sr-only">Home base</legend>
      <p className="text-muted-foreground -mt-1 text-xs sm:col-span-2">
        Optional. Where the driver starts from when they have no recent load,
        for ranking drivers by distance to a pickup.
      </p>
      <div className="grid gap-1.5 sm:col-span-2">
        <span className="sr-only" id={homeSearchLabelId}>
          Search the home base address
        </span>
        <AddressSearchPicker
          disabled={pending}
          fallback="Type the address below."
          labelledBy={homeSearchLabelId}
          onPick={(address) => {
            // The search fills the boxes; they stay editable.
            form.setFieldValue("homeStreet", address.street ?? "");
            form.setFieldValue("homeCity", address.city ?? "");
            form.setFieldValue("homeRegion", address.region ?? "");
            form.setFieldValue("homePostalCode", address.postalCode ?? "");

            if (address.country) {
              form.setFieldValue("homeCountry", address.country);
            }
          }}
          organizationId={organizationId}
          placeholder="Search an address to fill these in"
        />
      </div>
      <div className="sm:col-span-2">
        <form.AppField
          name="homeStreet"
          children={(field) => (
            <field.TextField label="Street" maxLength={300} />
          )}
        />
      </div>
      <form.AppField
        name="homeCity"
        children={(field) => <field.TextField label="City" maxLength={100} />}
      />
      <form.AppField
        name="homeRegion"
        children={(field) => (
          <field.TextField label="State or region" maxLength={100} />
        )}
      />
      <form.AppField
        name="homePostalCode"
        children={(field) => (
          <field.TextField label="Postal code" maxLength={30} />
        )}
      />
      <form.AppField
        name="homeCountry"
        children={(field) => (
          <field.TextField label="Country" maxLength={100} />
        )}
      />
    </fieldset>
  );

  const notes = (
    <form.AppField
      name="notes"
      children={(field) => (
        <field.TextareaField autoFocus label="Notes" maxLength={5000} />
      )}
    />
  );

  const sections = { contact, equipment, homeBase, notes };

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
                  label="Driver name"
                  maxLength={200}
                />
              )}
            />
            {contact}
            {equipment}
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
