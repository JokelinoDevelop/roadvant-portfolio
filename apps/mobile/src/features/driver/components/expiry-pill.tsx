import { StatusBadge } from "@/components/ui/status-badge";

import { requestExpiryLabel, requestExpiryTone } from "../list/request-expiry";

type ExpiryPillProps = { expiresAt: string | null; now: Date };

/**
 * Time left on an offer: amber within the day, red in the final 15 minutes,
 * neutral once lapsed. Renders nothing when the offer is not close to expiring.
 */
export function ExpiryPill({ expiresAt, now }: ExpiryPillProps) {
  const label = requestExpiryLabel(expiresAt, now);
  const tone = requestExpiryTone(expiresAt, now);

  if (label === null || tone === null) {
    return null;
  }

  return <StatusBadge label={label} tone={tone} />;
}
