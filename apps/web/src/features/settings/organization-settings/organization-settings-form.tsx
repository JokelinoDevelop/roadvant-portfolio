import { ApiError } from "@roadvant/api-client";
import type { FormEvent } from "react";

import { useAppForm } from "@/components/form/hooks";
import { TimeZoneField } from "@/components/form/time-zone/time-zone-field";
import { FieldGroup, FieldSeparator } from "@/components/ui/field";

import { SettingsFormActions } from "../shared/settings-form-actions";
import { organizationSettingsFormOptions } from "./organization-settings-form.options";
import type { OrganizationSettingsValues } from "./organization-settings-form.options";
import { useUpdateOrganizationSettings } from "./update-organization-settings.mutation";

type OrganizationSettingsFormProps = {
  organizationId: string;
  savedValues: OrganizationSettingsValues;
};

/**
 * Name, time zone, how customers reach the office, and what happens by
 * itself; owners and managers only.
 */
export function OrganizationSettingsForm({
  organizationId,
  savedValues,
}: OrganizationSettingsFormProps) {
  const { mutateAsync, isPending } = useUpdateOrganizationSettings();

  const form = useAppForm({
    ...organizationSettingsFormOptions(savedValues),
    onSubmit: async ({ value, formApi }) => {
      const values = {
        name: value.name.trim(),
        timeZone: value.timeZone,
        autoStopProgressEnabled: value.autoStopProgressEnabled,
        approachEmailsEnabled: value.approachEmailsEnabled,
        delayEmailsEnabled: value.delayEmailsEnabled,
        contactPhone: value.contactPhone.trim(),
        contactEmail: value.contactEmail.trim(),
      };

      await mutateAsync({ organizationId, values });
      formApi.reset(values);
    },
  });

  return (
    <form className="grid gap-5" onSubmit={handleSubmit}>
      <div className="grid items-start gap-x-3 gap-y-5 sm:grid-cols-2">
        <form.AppField
          name="name"
          children={(field) => (
            <field.TextField autoComplete="organization" label="Name" />
          )}
        />
        <form.AppField
          name="timeZone"
          children={() => (
            <TimeZoneField
              description="Sets the date for the board and its views."
              disabled={isPending}
              initialTimeZone={savedValues.timeZone}
            />
          )}
        />
      </div>
      <FieldSeparator />
      <h3 className="text-base font-semibold">For your customers</h3>
      <div className="grid items-start gap-x-3 gap-y-5 sm:grid-cols-2">
        <form.AppField
          name="contactPhone"
          children={(field) => (
            <field.TextField
              autoComplete="tel"
              description="Shown on customer tracking pages."
              label="Phone customers can call about a shipment"
              type="tel"
            />
          )}
        />
        <form.AppField
          name="contactEmail"
          children={(field) => (
            <field.TextField
              autoComplete="email"
              label="Email customers can write to"
              type="email"
            />
          )}
        />
      </div>
      <FieldSeparator />
      <h3 className="text-base font-semibold">Automation</h3>
      <FieldGroup>
        <form.AppField
          name="autoStopProgressEnabled"
          children={(field) => (
            <field.SwitchField
              description="Phone-detected times count toward on-time performance and detention. You can correct them. Manual entries always take priority."
              label="Record arrivals and departures automatically from location"
            />
          )}
        />
        <form.AppField
          name="approachEmailsEnabled"
          children={(field) => (
            <field.SwitchField
              description="Email tracking link recipients about 30 minutes before arrival."
              label="Email shippers when the truck is about 30 minutes away"
            />
          )}
        />
        <form.AppField
          name="delayEmailsEnabled"
          children={(field) => (
            <field.SwitchField
              description="Email the load’s customer contacts once with the revised ETA if the truck will miss its window. You can still send manual updates."
              label="Email customers when a load is running late"
            />
          )}
        />
      </FieldGroup>
      <form.AppForm>
        <SettingsFormActions submitLabel="Save organization" />
      </form.AppForm>
    </form>
  );

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    event.stopPropagation();

    try {
      await form.handleSubmit();
    } catch (error) {
      // The mutation toasts request errors; the form keeps the draft.
      if (!(error instanceof ApiError)) {
        throw error;
      }
    }
  }
}
