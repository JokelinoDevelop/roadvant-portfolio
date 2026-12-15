import { ALL_CUSTOMERS_ROLES } from "@roadvant/shared/teams";
import { sql } from "drizzle-orm";
import type { AnyColumn, SQL, SQLWrapper } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";

import {
  deliveries,
  memberCustomerAccess,
  teamCustomers,
  teamMembers,
} from "@/core/database/schemas";

import type { CustomerScope } from "./customer-scope";

/**
 * The customer scope rule, written once. Every fragment uses its own table
 * aliases so it can sit inside a query that already reads the same tables.
 */

const scopeTeamMembers = alias(teamMembers, "scope_team_members");

const scopeTeamCustomers = alias(teamCustomers, "scope_team_customers");

const scopeAccess = alias(memberCustomerAccess, "scope_member_access");

const scopeDeliveries = alias(deliveries, "scope_deliveries");

type Operand = SQLWrapper | string;

/** The membership columns the per-member forms read. */
export type MemberColumns = {
  organizationId: AnyColumn;
  userId: AnyColumn;
  role: AnyColumn;
};

/**
 * True when the member sees every customer: an owner or manager, or stored
 * access `all`. A missing access row is `teams`.
 */
export function memberSeesAllCustomers(member: MemberColumns): SQL {
  return sql`(${member.role} IN (${sql.join(
    ALL_CUSTOMERS_ROLES.map((role) => sql`${role}`),
    sql`, `
  )}) OR EXISTS (
    SELECT 1 FROM ${memberCustomerAccess} AS ${scopeAccess}
    WHERE ${scopeAccess.organizationId} = ${member.organizationId}
      AND ${scopeAccess.userId} = ${member.userId}
      AND ${scopeAccess.access} = 'all'
  ))`;
}

/** True when a team the user is on in the organization has the customer. */
export function teamsCoverCustomer(
  organizationId: Operand,
  userId: Operand,
  customerId: Operand
): SQL {
  return sql`EXISTS (
    SELECT 1 FROM ${teamMembers} AS ${scopeTeamMembers}
    INNER JOIN ${teamCustomers} AS ${scopeTeamCustomers}
      ON ${scopeTeamCustomers.teamId} = ${scopeTeamMembers.teamId}
     AND ${scopeTeamCustomers.organizationId} = ${scopeTeamMembers.organizationId}
    WHERE ${scopeTeamMembers.organizationId} = ${organizationId}
      AND ${scopeTeamMembers.userId} = ${userId}
      AND ${scopeTeamCustomers.customerId} = ${customerId}
  )`;
}

/**
 * Limits a customer id column (`customers.id`, `deliveries.customer_id`) to
 * the scope. `undefined` for an unrestricted scope, so `and(...)` drops it.
 */
export function customerInScope(
  scope: CustomerScope,
  customerIdColumn: SQLWrapper
): SQL | undefined {
  if (scope.kind === "all") {
    return undefined;
  }

  return teamsCoverCustomer(
    scope.organizationId,
    scope.userId,
    customerIdColumn
  );
}

/** {@link customerInScope} for tables that hold a delivery id and no customer. */
export function deliveryInScope(
  scope: CustomerScope,
  deliveryIdColumn: SQLWrapper
): SQL | undefined {
  if (scope.kind === "all") {
    return undefined;
  }

  return sql`EXISTS (
    SELECT 1 FROM ${deliveries} AS ${scopeDeliveries}
    WHERE ${scopeDeliveries.id} = ${deliveryIdColumn}
      AND ${teamsCoverCustomer(scope.organizationId, scope.userId, scopeDeliveries.customerId)}
  )`;
}

/**
 * The set-based form for choosing recipients: true for each member whose
 * scope covers the customer. Agrees with resolving the member's scope and
 * applying {@link customerInScope}.
 */
export function memberCanSeeCustomer(
  member: MemberColumns,
  customerId: Operand
): SQL {
  return sql`(${memberSeesAllCustomers(member)} OR ${teamsCoverCustomer(
    member.organizationId,
    member.userId,
    customerId
  )})`;
}
