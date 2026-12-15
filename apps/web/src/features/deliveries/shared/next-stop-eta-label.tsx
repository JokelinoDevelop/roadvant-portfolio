import { useActiveOrganization } from "@/features/organizations/organization-picker/use-active-organization";
import { useNow } from "@/hooks/use-now";
import { cn } from "@/lib/utils";

import { describeNextStopEta } from "./next-stop-eta";
import type { NextStopEtaData } from "./next-stop-eta";

const timingTones = {
  early: "text-muted-foreground",
  late: "text-destructive-text",
  on_time: "text-success-text",
} as const;

type NextStopEtaLabelProps = {
  eta: NextStopEtaData;
  className?: string;
};

/**
 * "ETA 2:20 PM · 20 m late" in the organization's time zone. Renders nothing
 * until the client clock is known, as a day label would not hydrate cleanly.
 */
export function NextStopEtaLabel({ eta, className }: NextStopEtaLabelProps) {
  const { activeOrganization } = useActiveOrganization();
  const now = useNow(60_000);

  if (now === null) {
    return null;
  }

  const { basis, label, timing } = describeNextStopEta(
    eta,
    activeOrganization?.timeZone ?? "UTC",
    now
  );

  return (
    <span
      className={cn("whitespace-nowrap tabular-nums", className)}
      title={basis}
    >
      <span className="text-muted-foreground">{label}</span>
      {timing ? (
        <span className={cn("font-medium", timingTones[timing.tone])}>
          {" "}
          · {timing.label}
        </span>
      ) : null}
    </span>
  );
}
