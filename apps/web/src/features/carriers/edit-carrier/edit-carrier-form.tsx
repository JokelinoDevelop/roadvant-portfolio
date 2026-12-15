import { useState } from "react";

import type { Carrier } from "../carriers.types";
import { CarrierForm } from "../shared/carrier-form";
import type { CarrierFormSection } from "../shared/carrier-form";
import { editCarrierFormOptions } from "./edit-carrier-form.options";
import { useEditCarrier } from "./edit-carrier.mutation";

type EditCarrierFormProps = {
  organizationId: string;
  carrier: Carrier;
  /** Edits one part of the profile instead of its essentials. */
  section?: CarrierFormSection;
  onPendingChange: (pending: boolean) => void;
  onSuccess: () => void;
};

export function EditCarrierForm({
  organizationId,
  carrier,
  section,
  onPendingChange,
  onSuccess,
}: EditCarrierFormProps) {
  // oxlint-disable-next-line react/hook-use-state -- Preserve the editor baseline across refetches.
  const [options] = useState(() => editCarrierFormOptions(carrier));
  const mutation = useEditCarrier(organizationId);

  return (
    <CarrierForm
      {...options}
      pending={mutation.isPending}
      section={section}
      submitLabel="Save"
      onSubmit={async (body) => {
        onPendingChange(true);

        try {
          await mutation.mutateAsync({ carrierId: carrier.id, body });
          onSuccess();
        } catch {
          /* Mutation owns the error toast. */
        } finally {
          onPendingChange(false);
        }
      }}
    />
  );
}
