import { TransactionHost } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import {
  customers,
  deliveries,
  members,
  teamCustomers,
  teamMembers,
  teams,
  users,
} from "@/core/database/schemas";
import { OPEN_STATUSES } from "@/deliveries/delivery/delivery-list.filters";

import type { CustomerScope } from "./customer-scope/customer-scope";
import {
  customerInScope,
  memberSeesAllCustomers,
} from "./customer-scope/customer-scope.sql";
import { customerTeamsJson } from "./team-summary.sql";

const TEAM_COLUMNS = {
  id: teams.id,
  name: teams.name,
  createdAt: teams.createdAt,
  updatedAt: teams.updatedAt,
};

/** Teams, their members and their customers. Writes only the team tables. */
@Injectable()
export class TeamsRepository {
  constructor(
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>
  ) {}

  /** Every team, by name, with its member count and the customers the viewer can see. */
  listWithCounts(organizationId: string, scope: CustomerScope) {
    const memberCount = this.txHost.tx.$count(
      teamMembers,
      eq(teamMembers.teamId, teams.id)
    );

    const customerCount = this.txHost.tx.$count(
      teamCustomers,
      and(
        eq(teamCustomers.teamId, teams.id),
        customerInScope(scope, teamCustomers.customerId)
      )
    );

    return this.txHost.tx
      .select({ id: teams.id, name: teams.name, memberCount, customerCount })
      .from(teams)
      .where(eq(teams.organizationId, organizationId))
      .orderBy(asc(sql`lower(${teams.name})`), asc(teams.id));
  }

  async findById(organizationId: string, teamId: string) {
    const [team] = await this.txHost.tx
      .select(TEAM_COLUMNS)
      .from(teams)
      .where(
        and(eq(teams.organizationId, organizationId), eq(teams.id, teamId))
      )
      .limit(1);

    return team;
  }

  findByIds(organizationId: string, teamIds: readonly string[]) {
    if (teamIds.length === 0) {
      return Promise.resolve([]);
    }

    return this.txHost.tx
      .select({ id: teams.id, name: teams.name })
      .from(teams)
      .where(
        and(
          eq(teams.organizationId, organizationId),
          inArray(teams.id, [...teamIds])
        )
      );
  }

  async insert(organizationId: string, actorId: string, name: string) {
    const [team] = await this.txHost.tx
      .insert(teams)
      .values({ organizationId, name, createdBy: actorId })
      .returning(TEAM_COLUMNS);

    if (!team) {
      throw new Error("Team insert returned no row");
    }

    return team;
  }

  async rename(organizationId: string, teamId: string, name: string) {
    const [team] = await this.txHost.tx
      .update(teams)
      .set({ name })
      .where(
        and(eq(teams.organizationId, organizationId), eq(teams.id, teamId))
      )
      .returning(TEAM_COLUMNS);

    return team;
  }

  async delete(organizationId: string, teamId: string) {
    const [team] = await this.txHost.tx
      .delete(teams)
      .where(
        and(eq(teams.organizationId, organizationId), eq(teams.id, teamId))
      )
      .returning({ id: teams.id, name: teams.name });

    return team;
  }

  /** The team's members by name, with their effective customer access. */
  findMembers(organizationId: string, teamId: string) {
    return this.txHost.tx
      .select({
        userId: members.userId,
        name: users.name,
        email: users.email,
        image: users.image,
        role: members.role,
        seesAllCustomers: memberSeesAllCustomers(members).mapWith(Boolean),
        lastActiveAt: users.lastActiveAt,
      })
      .from(teamMembers)
      .innerJoin(
        members,
        and(
          eq(members.organizationId, teamMembers.organizationId),
          eq(members.userId, teamMembers.userId)
        )
      )
      .innerJoin(users, eq(users.id, members.userId))
      .where(
        and(
          eq(teamMembers.organizationId, organizationId),
          eq(teamMembers.teamId, teamId)
        )
      )
      .orderBy(asc(users.name), asc(users.id));
  }

  /**
   * The team's active customers the viewer can see, by name, each with its
   * open loads and every team it is on.
   */
  findCustomers(organizationId: string, teamId: string, scope: CustomerScope) {
    const openLoadCount = this.txHost.tx.$count(
      deliveries,
      and(
        eq(deliveries.organizationId, customers.organizationId),
        eq(deliveries.customerId, customers.id),
        inArray(deliveries.status, OPEN_STATUSES)
      )
    );

    return this.txHost.tx
      .select({
        id: customers.id,
        name: customers.name,
        openLoadCount,
        teams: customerTeamsJson(customers.organizationId, customers.id),
      })
      .from(teamCustomers)
      .innerJoin(
        customers,
        and(
          eq(customers.organizationId, teamCustomers.organizationId),
          eq(customers.id, teamCustomers.customerId)
        )
      )
      .where(
        and(
          eq(teamCustomers.organizationId, organizationId),
          eq(teamCustomers.teamId, teamId),
          isNull(customers.archivedAt),
          customerInScope(scope, customers.id)
        )
      )
      .orderBy(asc(sql`lower(${customers.name})`), asc(customers.id));
  }

  /** A member of the organization with the name the audit log records. */
  async findMember(organizationId: string, userId: string) {
    const [member] = await this.txHost.tx
      .select({ userId: members.userId, name: users.name, role: members.role })
      .from(members)
      .innerJoin(users, eq(users.id, members.userId))
      .where(
        and(
          eq(members.organizationId, organizationId),
          eq(members.userId, userId)
        )
      )
      .limit(1);

    return member;
  }

  /** A customer of the organization with the name the audit log records. */
  async findCustomer(organizationId: string, customerId: string) {
    const [customer] = await this.txHost.tx
      .select({ id: customers.id, name: customers.name })
      .from(customers)
      .where(
        and(
          eq(customers.organizationId, organizationId),
          eq(customers.id, customerId)
        )
      )
      .limit(1);

    return customer;
  }

  /** Whether a row was added; false when the member was already on the team. */
  async addMember(organizationId: string, teamId: string, userId: string) {
    const added = await this.txHost.tx
      .insert(teamMembers)
      .values({ organizationId, teamId, userId })
      .onConflictDoNothing()
      .returning({ userId: teamMembers.userId });

    return added.length > 0;
  }

  async removeMember(organizationId: string, teamId: string, userId: string) {
    const removed = await this.txHost.tx
      .delete(teamMembers)
      .where(
        and(
          eq(teamMembers.organizationId, organizationId),
          eq(teamMembers.teamId, teamId),
          eq(teamMembers.userId, userId)
        )
      )
      .returning({ userId: teamMembers.userId });

    return removed.length > 0;
  }

  async addCustomer(
    organizationId: string,
    teamId: string,
    customerId: string
  ) {
    const added = await this.txHost.tx
      .insert(teamCustomers)
      .values({ organizationId, teamId, customerId })
      .onConflictDoNothing()
      .returning({ customerId: teamCustomers.customerId });

    return added.length > 0;
  }

  async removeCustomer(
    organizationId: string,
    teamId: string,
    customerId: string
  ) {
    const removed = await this.txHost.tx
      .delete(teamCustomers)
      .where(
        and(
          eq(teamCustomers.organizationId, organizationId),
          eq(teamCustomers.teamId, teamId),
          eq(teamCustomers.customerId, customerId)
        )
      )
      .returning({ customerId: teamCustomers.customerId });

    return removed.length > 0;
  }

  /** The teams a customer is on, by name. */
  findCustomerTeams(organizationId: string, customerId: string) {
    return this.txHost.tx
      .select({ id: teams.id, name: teams.name })
      .from(teamCustomers)
      .innerJoin(
        teams,
        and(
          eq(teams.organizationId, teamCustomers.organizationId),
          eq(teams.id, teamCustomers.teamId)
        )
      )
      .where(
        and(
          eq(teamCustomers.organizationId, organizationId),
          eq(teamCustomers.customerId, customerId)
        )
      )
      .orderBy(asc(sql`lower(${teams.name})`), asc(teams.id));
  }

  /** The teams a user is on, by name. */
  findUserTeams(organizationId: string, userId: string) {
    return this.txHost.tx
      .select({ id: teams.id, name: teams.name })
      .from(teamMembers)
      .innerJoin(
        teams,
        and(
          eq(teams.organizationId, teamMembers.organizationId),
          eq(teams.id, teamMembers.teamId)
        )
      )
      .where(
        and(
          eq(teamMembers.organizationId, organizationId),
          eq(teamMembers.userId, userId)
        )
      )
      .orderBy(asc(sql`lower(${teams.name})`), asc(teams.id));
  }

  /** Members whose access is `teams` and who would be on no team without this one. */
  findMembersLeftWithoutTeam(organizationId: string, teamId: string) {
    return this.txHost.tx
      .select({ userId: members.userId, name: users.name })
      .from(teamMembers)
      .innerJoin(
        members,
        and(
          eq(members.organizationId, teamMembers.organizationId),
          eq(members.userId, teamMembers.userId)
        )
      )
      .innerJoin(users, eq(users.id, members.userId))
      .where(
        and(
          eq(teamMembers.organizationId, organizationId),
          eq(teamMembers.teamId, teamId),
          sql`NOT ${memberSeesAllCustomers(members)}`,
          sql`NOT EXISTS (
            SELECT 1 FROM ${teamMembers} other
            WHERE other.organization_id = ${teamMembers.organizationId}
              AND other.user_id = ${teamMembers.userId}
              AND other.team_id <> ${teamMembers.teamId}
          )`
        )
      )
      .orderBy(asc(users.name));
  }

  /** Whether the organization has at least one team. */
  async hasAnyTeam(organizationId: string) {
    const [team] = await this.txHost.tx
      .select({ id: teams.id })
      .from(teams)
      .where(eq(teams.organizationId, organizationId))
      .limit(1);

    return team !== undefined;
  }

  /** Whether any member is set to Team customers (owners and managers excluded). */
  async hasRestrictedMember(organizationId: string) {
    const [member] = await this.txHost.tx
      .select({ userId: members.userId })
      .from(members)
      .where(
        and(
          eq(members.organizationId, organizationId),
          sql`NOT ${memberSeesAllCustomers(members)}`
        )
      )
      .limit(1);

    return member !== undefined;
  }
}
