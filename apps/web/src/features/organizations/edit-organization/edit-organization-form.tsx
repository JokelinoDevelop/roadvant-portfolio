import { ApiError } from "@roadvant/api-client";
import { Building, Link2 } from "lucide-react";
import type { FormEvent } from "react";

import { useAppForm } from "@/components/form/hooks";
import { Button } from "@/components/ui/button";
import { DialogClose, DialogFooter } from "@/components/ui/dialog";
import { FieldGroup } from "@/components/ui/field";
import { authClient } from "@/lib/better-auth/auth-client";

import type { Organization } from "../organizations.types";
import { OrganizationOwnerField } from "../shared/organization-owner-field";
import { editOrganizationFormOptions } from "./edit-organization-form.options";
import { useEditOrganization } from "./edit-organization.mutation";

type EditOrganizationFormProps = {
  organization: Organization;
  onSaved: () => void;
};

export function EditOrganizationForm({
  organization,
  onSaved,
}: EditOrganizationFormProps) {
  const { mutateAsync, isPending } = useEditOrganization();

  const form = useAppForm({
    ...editOrganizationFormOptions(organization),
    onSubmit: async ({ value }) => {
      await mutateAsync({ ...value, organizationId: organization.id });

      onSaved();
    },
  });

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <FieldGroup>
        <form.AppField
          name="name"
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
            onBlurAsync: async ({ value, fieldApi }) => {
              const { isDefaultValue } = fieldApi.getMeta();

              if (!isDefaultValue) {
                const { error } = await authClient.organization.checkSlug({
                  slug: value,
                });

                return error?.message;
              }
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
              defaultOwner={organization.owner}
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
          <form.SubmitButton requireDirty>Update</form.SubmitButton>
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
