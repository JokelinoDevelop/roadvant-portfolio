/**
 * Teams and customer access vocabulary. The API and the broker app read these
 * so the access values and their limits cannot drift.
 */

import type { OrganizationRole } from "./organization-permissions";

/**
 * Which customers a member sees:
 * - `all`: every customer their role allows.
 * - `teams`: only customers assigned to a team they are on; nothing on no team.
 */
export const CUSTOMER_ACCESS_LEVELS = ["all", "teams"] as const;

export type CustomerAccess = (typeof CUSTOMER_ACCESS_LEVELS)[number];

/** Roles that always see every customer, whatever their stored access. */
export const ALL_CUSTOMERS_ROLES = [
  "owner",
  "manager",
] as const satisfies readonly OrganizationRole[];

export function roleAlwaysSeesAllCustomers(role: string): boolean {
  // SAFETY: widening the role tuple to strings only lets `includes` test any string.
  return (ALL_CUSTOMERS_ROLES as readonly string[]).includes(role);
}

/** How each access level is named and explained wherever a person picks one. */
export const customerAccessDetails: Record<
  CustomerAccess,
  { label: string; description: string }
> = {
  all: {
    label: "All customers",
    description: "Sees every customer and load their role allows.",
  },
  teams: {
    label: "Team customers",
    description:
      "Sees only the customers of their teams, and nothing until added to one.",
  },
};

export const MAX_TEAM_NAME_LENGTH = 80;
