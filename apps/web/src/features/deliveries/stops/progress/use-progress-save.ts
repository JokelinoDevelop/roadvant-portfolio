import type { StopMilestoneKind } from "../../deliveries.types";
import { useSetStopMilestone } from "./set-stop-milestone.mutation";

type UseProgressSaveProps = {
  organizationId: string;
  deliveryId: string;
  stopId: string;
  type: StopMilestoneKind;
  onSuccess: () => void;
  onPendingChange: (pending: boolean) => void;
};

/**
 * Connects milestone writes to the editor's pending and close lifecycle.
 * Failed writes leave the editor and input intact for retry; the mutation owns
 * error toasts and cache updates. Parent pending state also guards dismissal
 * until the write and its cache work finish.
 */
export function useProgressSave({
  organizationId,
  deliveryId,
  stopId,
  type,
  onSuccess,
  onPendingChange,
}: UseProgressSaveProps) {
  const { isPending, mutateAsync } = useSetStopMilestone(
    organizationId,
    deliveryId
  );

  async function save(value: string | null) {
    if (isPending) {
      return;
    }

    onPendingChange(true);

    try {
      await mutateAsync({ body: { value }, stopId, type });
      onSuccess();
    } catch {
      // The mutation owns the toast. Keep the editor open for a retry.
    } finally {
      onPendingChange(false);
    }
  }

  return { isPending, save };
}
