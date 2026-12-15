import { ApiError } from "@roadvant/api-client";
import { Link } from "@tanstack/react-router";
import { Building2 } from "lucide-react";
import { useEffect } from "react";
import type { FormEvent } from "react";

import { useAppForm } from "@/components/form/hooks";
import { TimeZoneField } from "@/components/form/time-zone/time-zone-field";
import { FieldGroup } from "@/components/ui/field";

import { createOwnOrganizationFormOptions } from "./create-own-organization-form.options";
import {
  ALREADY_IN_ORGANIZATION_STATUS,
  useCreateOwnOrganization,
} from "./create-own-organization.mutation";

export function CreateOwnOrganizationForm() {
  const { error, isPending, mutateAsync } = useCreateOwnOrganization();

  const form = useAppForm({
    ...createOwnOrganizationFormOptions,
    onSubmit: async ({ value }) => {
      await mutateAsync({ name: value.name.trim(), timeZone: value.timeZone });
    },
  });

  // Only the browser knows the person's zone, so it is filled in after
  // hydration rather than rendered, which would differ from the server's.
  useEffect(() => {
    if (form.getFieldValue("timeZone") === "") {
      form.setFieldValue(
        "timeZone",
        Intl.DateTimeFormat().resolvedOptions().timeZone,
        { dontValidate: true }
      );
    }
  }, [form]);

  return (
    <form className="space-y-4" onSubmit={handleSubmit}>
      <FieldGroup>
        <form.AppField
          name="name"
          children={(field) => (
            <field.TextField
              autoComplete="organization"
              autoFocus
              iconLeft={<Building2 />}
              label="Company name"
              placeholder="Northstar Freight"
            />
          )}
        />
        <form.AppField
          name="timeZone"
          children={() => (
            <TimeZoneField
              description="Defines “today” for your team. You can change it later in Settings."
              disabled={isPending}
              initialTimeZone=""
            />
          )}
        />
      </FieldGroup>

      {error?.status === ALREADY_IN_ORGANIZATION_STATUS ? (
        <p className="text-destructive text-sm" role="alert">
          You already belong to an organization.{" "}
          <Link
            className="font-semibold underline underline-offset-4"
            // A new document re-reads the memberships this page cached as none.
            reloadDocument
            to="/deliveries"
          >
            Go to deliveries
          </Link>
        </p>
      ) : null}

      <form.AppForm>
        <form.SubmitButton className="w-full" size="lg">
          Create organization
        </form.SubmitButton>
      </form.AppForm>
    </form>
  );

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    event.stopPropagation();

    try {
      await form.handleSubmit();
    } catch (submitError) {
      // The mutation reports request errors; the form keeps the draft.
      if (!(submitError instanceof ApiError)) {
        throw submitError;
      }
    }
  }
}
