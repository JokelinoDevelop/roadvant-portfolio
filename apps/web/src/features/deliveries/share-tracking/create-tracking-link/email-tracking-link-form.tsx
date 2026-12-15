import type { FormEvent } from "react";

import { useAppForm } from "@/components/form/hooks";
import { customerContactRoleLabels } from "@/features/customers/contacts/shared/customer-contact-fields-schema";
import type { CustomerContact } from "@/features/customers/customers.types";

import { useCreateTrackingLink } from "./create-tracking-link.mutation";
import { emailTrackingLinkFormOptions } from "./email-tracking-link-form.options";

const EMAIL_INPUT_ID = "tracking-link-email";

type EmailTrackingLinkFormProps = {
  organizationId: string;
  deliveryId: string;
  /** The customer's address, offered as the recipient; blank when unknown. */
  defaultEmail: string;
  /** The customer's current contacts, suggested as recipients. */
  suggestedContacts: CustomerContact[];
};

/**
 * Emails the tracking page to one person. They get a link of their own, named
 * after them, so it can be turned off without touching anyone else's.
 */
export function EmailTrackingLinkForm({
  organizationId,
  deliveryId,
  defaultEmail,
  suggestedContacts,
}: EmailTrackingLinkFormProps) {
  const { isPending, mutateAsync } = useCreateTrackingLink(
    organizationId,
    deliveryId
  );

  const form = useAppForm({
    ...emailTrackingLinkFormOptions,
    defaultValues: { email: defaultEmail },
    onSubmit: async ({ value, formApi }) => {
      const email = value.email.trim();

      const contact = suggestedContacts.find(
        (candidate) => candidate.email.toLowerCase() === email.toLowerCase()
      );

      try {
        await mutateAsync({ email, label: contact?.name ?? email });
        formApi.reset({ email: "" });
      } catch {
        // The mutation owns the error toast; consume the rejected submission.
      }
    },
  });

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    event.stopPropagation();

    void form.handleSubmit();
  }

  return (
    <form className="space-y-1.5" onSubmit={handleSubmit}>
      <label className="text-sm font-medium" htmlFor={EMAIL_INPUT_ID}>
        Or email it to someone
      </label>
      <div className="flex items-start gap-2">
        <fieldset className="min-w-0 flex-1" disabled={isPending}>
          <form.AppField
            name="email"
            children={(field) => (
              <field.TextField
                id={EMAIL_INPUT_ID}
                list="tracking-link-contact-emails"
                type="email"
                placeholder="name@company.com"
              />
            )}
          />
          <datalist id="tracking-link-contact-emails">
            {suggestedContacts.map((contact) => (
              <option key={contact.id} value={contact.email}>
                {`${contact.name} · ${customerContactRoleLabels[contact.role]}`}
              </option>
            ))}
          </datalist>
        </fieldset>
        <form.AppForm>
          <form.SubmitButton disabled={isPending} variant="outline">
            Send
          </form.SubmitButton>
        </form.AppForm>
      </div>
    </form>
  );
}
