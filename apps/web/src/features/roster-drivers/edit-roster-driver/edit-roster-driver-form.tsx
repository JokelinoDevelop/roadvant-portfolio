import { useState } from "react";

import type { RosterDriver } from "../roster-drivers.types";
import { RosterDriverForm } from "../shared/roster-driver-form";
import type { RosterDriverFormSection } from "../shared/roster-driver-form";
import { editRosterDriverDefaultValues } from "./edit-roster-driver-form.options";
import { useEditRosterDriver } from "./edit-roster-driver.mutation";

type EditRosterDriverFormProps = {
  organizationId: string;
  driver: RosterDriver;
  /** Edits one part of the profile instead of all of it. */
  section?: RosterDriverFormSection;
  onPendingChange: (pending: boolean) => void;
  onSuccess: () => void;
};

export function EditRosterDriverForm({
  organizationId,
  driver,
  section,
  onPendingChange,
  onSuccess,
}: EditRosterDriverFormProps) {
  // oxlint-disable-next-line react/hook-use-state -- Preserve the editor baseline across refetches.
  const [defaultValues] = useState(() => editRosterDriverDefaultValues(driver));
  const mutation = useEditRosterDriver(organizationId);

  return (
    <RosterDriverForm
      defaultValues={defaultValues}
      organizationId={organizationId}
      pending={mutation.isPending}
      section={section}
      submitLabel={section ? "Save" : "Save driver"}
      onSubmit={async (body) => {
        onPendingChange(true);

        try {
          await mutation.mutateAsync({ rosterDriverId: driver.id, body });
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
