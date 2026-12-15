import {
  ORGANIZATION_ROLES,
  organizationRoles,
} from "@roadvant/shared/organization-permissions";
import type { OrganizationRole } from "@roadvant/shared/organization-permissions";
import { describe, expect, it } from "vitest";

const O = "owner";
const M = "manager";
const B = "broker";
const D = "dispatcher";
const A = "accounting";

/** The permission matrix in the organization roles plan: who holds each action. */
const matrix: [resource: string, action: string, roles: OrganizationRole[]][] =
  [
    ["delivery", "read", [O, M, B, D, A]],
    ["delivery", "create", [O, M, B]],
    ["delivery", "update", [O, M, B, D]],
    ["delivery", "assign", [O, M, B, D]],
    ["delivery", "cancel", [O, M, B]],
    ["rate", "read", [O, M, B, A]],
    ["rate", "update", [O, M, B]],
    ["accessorial", "decide", [O, M, B]],
    ["accessorial", "settle", [O, M, A]],
    ["document", "manage", [O, M, B, D, A]],
    ["customer", "read", [O, M, B, D, A]],
    ["customer", "manage", [O, M, B]],
    ["carrier", "read", [O, M, B, D, A]],
    ["carrier", "create", [O, M, B]],
    ["carrier", "update", [O, M, B, D]],
    ["carrier", "archive", [O, M, B]],
    ["rosterDriver", "read", [O, M, B, D, A]],
    ["rosterDriver", "create", [O, M, B]],
    ["rosterDriver", "update", [O, M, B, D]],
    ["rosterDriver", "archive", [O, M, B]],
    ["organization", "update", [O, M]],
    ["organization", "delete", [O]],
    ["member", "read", [O, M, B, D, A]],
    ["member", "create", [O, M]],
    ["member", "update", [O, M]],
    ["member", "delete", [O, M]],
    ["invitation", "create", [O, M]],
    ["invitation", "list", [O, M]],
    ["invitation", "cancel", [O, M]],
    ["team", "read", [O, M, B, D, A]],
    ["team", "create", [O, M]],
    ["team", "update", [O, M]],
    ["team", "delete", [O, M]],
  ];

const cases = matrix.flatMap(([resource, action, allowed]) =>
  ORGANIZATION_ROLES.map(
    (role) => [role, `${resource}:${action}`, allowed.includes(role)] as const
  )
);

describe("organization permission roles", () => {
  it.each(cases)("%s holds %s: %s", (role, permission, expected) => {
    // SAFETY: Every case name is built as "resource:action".
    const [resource, action] = permission.split(":") as [string, string];

    expect(
      organizationRoles[role].authorize({ [resource]: [action] }).success
    ).toBe(expected);
  });
});
