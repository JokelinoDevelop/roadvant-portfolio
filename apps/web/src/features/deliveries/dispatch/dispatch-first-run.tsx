import { EmptyState } from "@/components/app/empty-state";
import { SetupGuide } from "@/features/onboarding/setup-guide/setup-guide";

import { NewDeliveryButton } from "../create-delivery/new-delivery-button";

type DispatchFirstRunProps = { organizationId: string };

/** Before the first load: what the board will show, and the setup steps. */
export function DispatchFirstRun({ organizationId }: DispatchFirstRunProps) {
  return (
    <div className="flex flex-col pb-4">
      <EmptyState
        action={<NewDeliveryButton />}
        description="Create your first load and follow it here from booking to delivery, with live location once the driver starts."
        illustration="no-requests"
        title="No loads on the board yet"
      />
      <SetupGuide organizationId={organizationId} />
    </div>
  );
}
