import { TransactionHost } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import { and, asc, count, desc, eq, inArray } from "drizzle-orm";
import type { SQL } from "drizzle-orm";

import type { OrganizationRole } from "@/auth/organization.permissions";
import {
  atOrAfter,
  atOrBefore,
  containsText,
} from "@/common/database/query-filters";
import { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import {
  members as membersTable,
  organizations as orgTable,
  users as usersTable,
} from "@/core/database/schemas/auth.table";
import { memberSeesAllCustomers } from "@/teams/customer-scope/customer-scope.sql";
import { memberTeamsJson } from "@/teams/team-summary.sql";

/** Repository-local criteria for the admin member list. */
export type FindAllMembersCriteria = {
  createdFrom?: string;
  createdTo?: string;
  page: number;
  pageSize: number;
  roles?: OrganizationRole[];
  search?: string;
  sort: "asc" | "desc";
  sortBy: "createdAt";
};

/** Repository-local criteria for `GET /organizations/members`. */
export type FindMembersByOrganizationCriteria = {
  createdFrom?: string;
  createdTo?: string;
  page: number;
  pageSize: number;
  search?: string;
  sort: "asc" | "desc";
  sortBy: "name" | "createdAt";
};

@Injectable()
export class MembersRepository {
  constructor(
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>
  ) {}

  async findAll(query: FindAllMembersCriteria) {
    const { page, pageSize, sort, sortBy } = query;

    const direction = sort === "desc" ? desc : asc;

    const where = buildFilters(query);

    const [members, [countResult]] = await Promise.all([
      this.txHost.tx
        .select({
          id: membersTable.id,
          organization: {
            id: orgTable.id,
            logo: orgTable.logo,
            name: orgTable.name,
            slug: orgTable.slug,
          },
          role: membersTable.role,
          user: {
            email: usersTable.email,
            id: usersTable.id,
            image: usersTable.image,
            name: usersTable.name,
          },
        })
        .from(membersTable)
        .leftJoin(orgTable, eq(membersTable.organizationId, orgTable.id))
        .leftJoin(usersTable, eq(membersTable.userId, usersTable.id))
        .where(where)
        .orderBy(direction(membersTable[sortBy]), asc(membersTable.id))
        .limit(pageSize)
        .offset((page - 1) * pageSize),

      this.txHost.tx
        .select({ totalCount: count() })
        .from(membersTable)
        .leftJoin(usersTable, eq(membersTable.userId, usersTable.id))
        .where(where),
    ]);

    return { members, totalCount: countResult?.totalCount ?? 0 };
  }

  async removeMembership(memberId: string) {
    const [removed] = await this.txHost.tx
      .delete(membersTable)
      .where(eq(membersTable.id, memberId))
      .returning();

    return removed;
  }

  async findOwnerMembershipByOrgId(organizationId: string) {
    const [membership] = await this.txHost.tx
      .select()
      .from(membersTable)
      .where(
        and(
          eq(membersTable.organizationId, organizationId),
          eq(membersTable.role, "owner")
        )
      );

    return membership;
  }

  async findMembership(organizationId: string, userId: string) {
    const [membership] = await this.txHost.tx
      .select()
      .from(membersTable)
      .where(
        and(
          eq(membersTable.organizationId, organizationId),
          eq(membersTable.userId, userId)
        )
      );

    return membership;
  }

  /**
   * Whether the user belongs to any organization, holding their user row
   * until the caller's transaction ends so concurrent callers decide one at a
   * time. The lock is `NO KEY UPDATE` because a membership inserted on another
   * connection takes `KEY SHARE` on the same row and must not wait for it.
   */
  async hasMembershipLockingUser(userId: string) {
    await this.txHost.tx
      .select({ id: usersTable.id })
      .from(usersTable)
      .where(eq(usersTable.id, userId))
      .for("no key update");

    const [membership] = await this.txHost.tx
      .select({ id: membersTable.id })
      .from(membersTable)
      .where(eq(membersTable.userId, userId))
      .limit(1);

    return membership !== undefined;
  }

  async findMembersByOrganizationId(
    query: FindMembersByOrganizationCriteria,
    organizationId: string
  ) {
    const { page, pageSize, sort, sortBy } = query;

    const direction = sort === "desc" ? desc : asc;

    const orderBy =
      sortBy === "name"
        ? direction(usersTable.name)
        : direction(membersTable.createdAt);

    const where = buildOrganizationMembersFilters(query, organizationId);

    const [rows, [countResult]] = await Promise.all([
      this.txHost.tx
        .select({
          createdAt: membersTable.createdAt,
          id: membersTable.id,
          organizationId: membersTable.organizationId,
          role: membersTable.role,
          user: {
            email: usersTable.email,
            id: usersTable.id,
            image: usersTable.image,
            name: usersTable.name,
          },
          userId: membersTable.userId,
          teams: memberTeamsJson(
            membersTable.organizationId,
            membersTable.userId
          ),
          seesAllCustomers:
            memberSeesAllCustomers(membersTable).mapWith(Boolean),
        })
        .from(membersTable)
        .leftJoin(usersTable, eq(membersTable.userId, usersTable.id))
        .where(where)
        .orderBy(orderBy, asc(membersTable.id))
        .limit(pageSize)
        .offset((page - 1) * pageSize),
      this.txHost.tx
        .select({ totalCount: count() })
        .from(membersTable)
        .leftJoin(usersTable, eq(membersTable.userId, usersTable.id))
        .where(where),
    ]);

    return { rows, total: countResult?.totalCount ?? 0 };
  }

  async setMemberRole(memberId: string, role: OrganizationRole) {
    const [member] = await this.txHost.tx
      .update(membersTable)
      .set({ role })
      .where(eq(membersTable.id, memberId))
      .returning();

    return member;
  }

  async addMember(membership: {
    organizationId: string;
    role: OrganizationRole;
    userId: string;
  }) {
    return await this.txHost.tx
      .insert(membersTable)
      .values(membership)
      .returning();
  }
}

function buildFilters({
  search,
  roles,
  createdFrom,
  createdTo,
}: FindAllMembersCriteria): SQL | undefined {
  return and(
    containsText(usersTable.name, search),
    atOrAfter(membersTable.createdAt, createdFrom),
    atOrBefore(membersTable.createdAt, createdTo),
    roles && roles.length > 0 ? inArray(membersTable.role, roles) : undefined
  );
}

function buildOrganizationMembersFilters(
  { search, createdFrom, createdTo }: FindMembersByOrganizationCriteria,
  organizationId: string
): SQL | undefined {
  return and(
    eq(membersTable.organizationId, organizationId),
    containsText(usersTable.name, search),
    atOrAfter(membersTable.createdAt, createdFrom),
    atOrBefore(membersTable.createdAt, createdTo)
  );
}
