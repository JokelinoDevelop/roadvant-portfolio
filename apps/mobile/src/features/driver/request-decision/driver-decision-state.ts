export type DriverDecision = "accept" | "decline";

export type DriverDecisionResult = "accepted" | "declined";

export type DriverDecisionRecovery =
  | { status: "ready"; message?: string }
  | { status: "needs-check" | "checking" | "unavailable"; message: string }
  | { status: "resolved"; message?: never };
