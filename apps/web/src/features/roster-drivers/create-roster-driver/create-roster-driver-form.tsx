import type { RosterDriver } from "../roster-drivers.types";
import { emptyRosterDriverFields } from "../shared/roster-driver-fields-schema";
import { RosterDriverForm } from "../shared/roster-driver-form";
import { useCreateRosterDriver } from "./create-roster-driver.mutation";

type CreateRosterDriverFormProps = {
  organizationId: string;
  onPendingChange: (pending: boolean) => void;
  onCreated: (driver: RosterDriver) => void;
};

export function CreateRosterDriverForm({
  organizationId,
  onPendingChange,
  onCreated,
}: CreateRosterDriverFormProps) {
  const mutation = useCreateRosterDriver(organizationId);

  return (
    <RosterDriverForm
      defaultValues={emptyRosterDriverFields}
      organizationId={organizationId}
      pending={mutation.isPending}
      submitLabel="Add driver"
      onSubmit={async (values) => {
        onPendingChange(true);

        try {
          const driver = await mutation.mutateAsync(values);
          onCreated(driver);
        } catch {
          /* The mutation reports the error; retain the draft. */
        } finally {
          onPendingChange(false);
        }
      }}
    />
  );
}
