import { StatusChip } from "@/components/app/status-badge";

import type { Carrier } from "../carriers.types";

type CarrierStatusChipProps = {
  carrier: Pick<Carrier, "status" | "archivedAt">;
};

/** Whether a carrier can take new loads: active, blocked, or archived (archive wins). */
export function CarrierStatusChip({ carrier }: CarrierStatusChipProps) {
  if (carrier.archivedAt) {
    return <StatusChip tone="off">Archived</StatusChip>;
  }

  return carrier.status === "blocked" ? (
    <StatusChip tone="late">Blocked</StatusChip>
  ) : (
    <StatusChip tone="on-time">Active</StatusChip>
  );
}
