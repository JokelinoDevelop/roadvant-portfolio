import { EmptyState } from "@/components/app/empty-state";
import { Card } from "@/components/ui/card";

import { PublicTrackingFrame } from "./public-tracking-frame";

/**
 * One state for unknown, revoked and expired links, mirroring the API: the
 * page never reveals which of them it was, nor whose link it was.
 */
export function PublicTrackingUnavailable() {
  return (
    <PublicTrackingFrame organizationName={null}>
      <Card variant="panel">
        <EmptyState
          description="This tracking link is invalid, has expired, or was turned off. Ask the sender for a new one."
          illustration="link-expired"
          title="This tracking link is not available"
        />
      </Card>
    </PublicTrackingFrame>
  );
}
