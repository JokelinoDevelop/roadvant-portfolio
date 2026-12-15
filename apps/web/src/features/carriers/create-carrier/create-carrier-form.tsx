import type { Carrier } from "../carriers.types";
import { CarrierForm } from "../shared/carrier-form";
import { createCarrierFormOptions } from "./create-carrier-form.options";
import { useCreateCarrier } from "./create-carrier.mutation";

type CreateCarrierFormProps = {
  organizationId: string;
  onPendingChange: (pending: boolean) => void;
  onCreated: (carrier: Carrier) => void;
};

export function CreateCarrierForm({
  organizationId,
  onPendingChange,
  onCreated,
}: CreateCarrierFormProps) {
  const mutation = useCreateCarrier(organizationId);

  return (
    <CarrierForm
      {...createCarrierFormOptions}
      pending={mutation.isPending}
      submitLabel="Add carrier"
      onSubmit={async (values) => {
        onPendingChange(true);

        try {
          const carrier = await mutation.mutateAsync(values);
          onCreated(carrier);
        } catch {
          /* The mutation reports the error; retain the draft. */
        } finally {
          onPendingChange(false);
        }
      }}
    />
  );
}
