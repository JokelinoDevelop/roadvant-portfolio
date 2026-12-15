/**
 * Which customers a viewer sees, resolved once per request. `all` adds no
 * filter; `teams` limits reads to customers assigned to a team the viewer is
 * on (none when they are on no team).
 */
export type CustomerScope =
  | { kind: "all" }
  | { kind: "teams"; organizationId: string; userId: string };

export const ALL_CUSTOMERS_SCOPE: CustomerScope = { kind: "all" };
