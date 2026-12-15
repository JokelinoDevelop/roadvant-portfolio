import { revalidateLogic } from "@tanstack/react-form";
import { useId } from "react";
import type { FormEvent, ReactNode } from "react";

import { useAppForm } from "@/components/form/hooks";
import { Button } from "@/components/ui/button";
import { DialogClose, DialogFooter } from "@/components/ui/dialog";
import { AddressSearchPicker } from "@/features/deliveries/create-delivery/address-search-picker";

import { CurrencyField } from "./currency-field";
import { customerFieldsSchema } from "./customer-fields-schema";
import type {
  CustomerFieldsPayload,
  CustomerFieldsValues,
} from "./customer-fields-schema";

/** One part of a customer's profile, edited on its own from its page. */
export type CustomerFormSection = "billing" | "company" | "detention" | "notes";

type CustomerFormProps = {
  /**
   * The part whose fields show. The rest of the profile is sent as it was
   * given, so saving one part never changes another. A new customer starts
   * with "company" alone and gets the rest on its page.
   */
  section: CustomerFormSection;
  organizationId: string;
  defaultValues: CustomerFieldsValues;
  pending: boolean;
  submitLabel: string;
  onSubmit: (values: CustomerFieldsPayload) => Promise<void>;
  /** Under the company fields: a new customer's teams. */
  children?: ReactNode;
};

/** The lines of an address as they are printed on an invoice. */
function addressBlock(address: {
  street: string | null;
  city: string | null;
  region: string | null;
  postalCode: string | null;
  country: string | null;
}) {
  const regionLine = [address.region, address.postalCode]
    .filter(Boolean)
    .join(" ");

  const cityLine = [address.city, regionLine].filter(Boolean).join(", ");

  return [address.street, cityLine, address.country].filter(Boolean).join("\n");
}

export function CustomerForm({
  section,
  organizationId,
  defaultValues,
  pending,
  submitLabel,
  onSubmit,
  children,
}: CustomerFormProps) {
  const form = useAppForm({
    defaultValues,
    validationLogic: revalidateLogic({
      mode: "submit",
      modeAfterSubmission: "change",
    }),
    validators: { onDynamic: customerFieldsSchema },
    onSubmit: async ({ value }) => {
      await onSubmit(customerFieldsSchema.parse(value));
    },
  });

  const billingSearchLabelId = useId();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    event.stopPropagation();
    void form.handleSubmit();
  }

  const company = (
    <div className="grid gap-4">
      <form.AppField
        name="name"
        children={(field) => (
          <field.TextField
            autoFocus={section === "company"}
            label="Company name"
            maxLength={200}
          />
        )}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <form.AppField
          name="email"
          children={(field) => <field.TextField label="Email" type="email" />}
        />
        <form.AppField
          name="phone"
          children={(field) => (
            <field.TextField label="Phone" maxLength={100} type="tel" />
          )}
        />
      </div>
      {children}
    </div>
  );

  const billing = (
    <fieldset className="grid gap-4">
      {/* The dialog's title already says Billing. */}
      <legend className="sr-only">Billing</legend>
      <div className="grid gap-4 sm:grid-cols-2">
        <form.AppField
          name="paymentTermsDays"
          children={(field) => (
            <field.TextField
              autoFocus
              description="Days to pay, e.g. 30. Empty if not agreed."
              iconRight={<span className="text-muted-foreground">days</span>}
              inputMode="numeric"
              label="Payment terms"
            />
          )}
        />
        <div className="grid grid-cols-[minmax(0,1fr)_6.5rem] gap-2">
          <form.AppField
            name="creditLimit"
            children={(field) => (
              <field.TextField
                description="For reference only."
                inputMode="decimal"
                label="Credit limit"
              />
            )}
          />
          <form.AppField
            name="creditLimitCurrency"
            children={() => (
              <CurrencyField disabled={pending} label="Currency" />
            )}
          />
        </div>
      </div>
      <div className="grid gap-1.5">
        <span className="sr-only" id={billingSearchLabelId}>
          Search the billing address
        </span>
        <AddressSearchPicker
          disabled={pending}
          fallback="Type the address below."
          labelledBy={billingSearchLabelId}
          onPick={(address) => {
            // The search fills the box; it stays editable.
            form.setFieldValue("billingAddress", addressBlock(address));
          }}
          organizationId={organizationId}
          placeholder="Search an address to fill this in"
        />
        <form.AppField
          name="billingAddress"
          children={(field) => (
            <field.TextareaField
              className="min-h-20"
              description="Where invoices go, as it should be printed on them."
              label="Billing address"
              maxLength={1000}
            />
          )}
        />
      </div>
    </fieldset>
  );

  const detention = (
    <fieldset className="grid gap-4 sm:grid-cols-2">
      <legend className="sr-only">Detention charged</legend>
      <form.AppField
        name="detentionFreeMinutes"
        children={(field) => (
          <field.TextField
            autoFocus
            description="Empty uses the organization default."
            iconRight={<span className="text-muted-foreground">minutes</span>}
            inputMode="numeric"
            label="Free time"
            placeholder="Default"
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
            placeholder="Default"
          />
        )}
      />
    </fieldset>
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

  const sections = { billing, company, detention, notes };

  return (
    <form className="space-y-4" onSubmit={submit}>
      <fieldset className="space-y-4" disabled={pending}>
        {sections[section]}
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
