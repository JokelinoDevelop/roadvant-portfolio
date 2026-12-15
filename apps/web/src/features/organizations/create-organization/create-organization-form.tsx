import { ApiError } from "@roadvant/api-client";
import { Building, Link2 } from "lucide-react";
import type { FormEvent } from "react";

import { useAppForm } from "@/components/form/hooks";
import { Button } from "@/components/ui/button";
import { DialogClose, DialogFooter } from "@/components/ui/dialog";
import { FieldGroup } from "@/components/ui/field";
import { authClient } from "@/lib/better-auth/auth-client";

import { slugFromOrganizationName } from "../shared/organization-form-schema";
import { OrganizationOwnerField } from "../shared/organization-owner-field";
import { createOrganizationFormOptions } from "./create-organization-form.options";
import { useCreateOrganization } from "./create-organization.mutation";

type CreateOrganizationFormProps = {
  onSuccess: () => void;
};

export function CreateOrganizationForm({
  onSuccess,
}: CreateOrganizationFormProps) {
  const { mutateAsync, isPending } = useCreateOrganization();

  const form = useAppForm({
    ...createOrganizationFormOptions,
    onSubmit: async ({ value }) => {
      await mutateAsync(value);

      onSuccess();
    },
  });

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <FieldGroup>
        <form.AppField
          name="name"
          listeners={{
            // The slug follows the name until the admin writes their own.
            onChange: ({ value }) => {
              if (!form.getFieldMeta("slug")?.isDirty) {
                form.setFieldValue("slug", slugFromOrganizationName(value), {
                  dontUpdateMeta: true,
                });
              }
            },
          }}
          children={(field) => (
            <field.TextField
              label="Name"
              placeholder="Acme Logistics"
              autoComplete="off"
              iconLeft={<Building />}
            />
          )}
        />
        <form.AppField
          name="slug"
          validators={{
            onBlurAsync: async ({ value }) => {
              const { error } = await authClient.organization.checkSlug({
                slug: value,
              });

              return error?.message;
            },
          }}
          children={(field) => (
            <field.TextField
              label="Slug"
              placeholder="acme-logistics"
              autoComplete="off"
              iconLeft={<Link2 />}
              description="Used in URLs. Lowercase letters, numbers and dashes."
            />
          )}
        />
        <form.AppField
          name="userId"
          children={() => (
            <OrganizationOwnerField
              label="Owner"
              placeholder="Search users by name or email"
              description="The user who will own the organization."
            />
          )}
        />
      </FieldGroup>

      <DialogFooter>
        <DialogClose
          render={
            <Button variant="outline" disabled={isPending}>
              Cancel
            </Button>
          }
        />

        <form.AppForm>
          <form.SubmitButton>Create</form.SubmitButton>
        </form.AppForm>
      </DialogFooter>
    </form>
  );

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    event.stopPropagation();

    try {
      await form.handleSubmit();
    } catch (error) {
      // Mutation toasts own request errors; Form retains the failed draft.
      if (!(error instanceof ApiError)) {
        throw error;
      }
    }
  }
}
