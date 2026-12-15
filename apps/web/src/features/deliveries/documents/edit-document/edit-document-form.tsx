import type { FormEvent } from "react";

import { useAppForm } from "@/components/form/hooks";

import { DOCUMENT_KIND_ITEMS } from "../document-labels";
import type { DeliveryDocument } from "../documents.types";
import { editDocumentFormOptions } from "./edit-document-form.options";
import { useEditDocument } from "./edit-document.mutation";

type EditDocumentFormProps = {
  organizationId: string;
  deliveryId: string;
  document: DeliveryDocument;
  onSaved: () => void;
};

/** Lives inside the dialog content, so each opening starts from the saved values. */
export function EditDocumentForm({
  organizationId,
  deliveryId,
  document,
  onSaved,
}: EditDocumentFormProps) {
  const { isPending, mutateAsync } = useEditDocument(
    organizationId,
    deliveryId,
    document.id
  );

  const form = useAppForm({
    ...editDocumentFormOptions,
    defaultValues: { displayName: document.displayName, kind: document.kind },
    onSubmit: async ({ value }) => {
      try {
        await mutateAsync(value);
        onSaved();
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
    <form className="space-y-4" onSubmit={handleSubmit}>
      <fieldset className="space-y-4" disabled={isPending}>
        <form.AppField
          name="displayName"
          children={(field) => <field.TextField label="Name" />}
        />
        <form.AppField
          name="kind"
          children={(field) => (
            <field.SelectField items={DOCUMENT_KIND_ITEMS} label="Kind" />
          )}
        />
      </fieldset>
      <form.AppForm>
        <form.SubmitButton disabled={isPending}>Save</form.SubmitButton>
      </form.AppForm>
    </form>
  );
}
