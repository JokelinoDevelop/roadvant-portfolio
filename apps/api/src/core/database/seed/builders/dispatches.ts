import { offsetByHours } from "@/common/utils/date";
import { DriverRequest, requestEmailDispatches } from "@/core/database/schemas";
import type { RequestScenario } from "@/core/database/seed/builders/requests";

export function buildDispatchRows(
  scenarios: RequestScenario[],
  requestFor: (scenario: RequestScenario) => DriverRequest,
  now: Date
): (typeof requestEmailDispatches.$inferInsert)[] {
  return scenarios.map((source) => ({
    requestId: requestFor(source).id,
    status: source.config.dispatch.status,
    attemptCount: source.config.dispatch.attemptCount,
    createdAt: offsetByHours(now, source.config.dispatch.createdHours),
    updatedAt: offsetByHours(now, source.config.dispatch.lastAttemptHours),
    lastAttemptAt: offsetByHours(now, source.config.dispatch.lastAttemptHours),
    sentAt:
      source.config.dispatch.status === "sent"
        ? offsetByHours(now, source.config.dispatch.lastAttemptHours)
        : undefined,
    failureSummary:
      source.config.dispatch.status === "failed"
        ? "SMTP connection timed out before the request email could be delivered."
        : undefined,
  }));
}
