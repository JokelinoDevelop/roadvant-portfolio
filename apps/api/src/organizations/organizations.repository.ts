import { TransactionHost } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import {
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  isNotNull,
  isNull,
  ne,
  sql,
} from "drizzle-orm";
import type { SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";

import {
  atOrAfter,
  atOrBefore,
  containsText,
} from "@/common/database/query-filters";
import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import {
  carriers,
  customers,
  deliveries,
  members,
  organizations,
  rosterDrivers,
  users,
} from "@/core/database/schemas";

export type FindAllOrganizationsCriteria = {
  createdFrom?: string;
  createdTo?: string;
  deleting: boolean;
  page: number;
  pageSize: number;
  search?: string;
  sort: "asc" | "desc";
  sortBy: "name" | "createdAt";
};

export type UpdateOrganizationFields = {
  logo?: string | null;
  name?: string;
  slug?: string;
};

export type NewOrganization = {
  name: string;
  slug: string;
  timeZone: string;
};

@Injectable()
export class OrganizationsRepository {
  constructor(
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>
  ) {}

  async findAllWithOwner(query: FindAllOrganizationsCriteria) {
    const { page, pageSize, sort, sortBy } = query;

    const direction = sort === "desc" ? desc : asc;
    const where = buildFilters(query);

    const [rows, total] = await Promise.all([
      this.txHost.tx
        .select({
          createdAt: organizations.createdAt,
          id: organizations.id,
          logo: organizations.logo,
          name: organizations.name,
          slug: organizations.slug,
          deletionScheduledFor: organizations.deletionScheduledFor,
          owner: { email: users.email, id: users.id, name: users.name },
          ...organizationActivityColumns(),
        })
        .from(organizations)
        .leftJoin(
          members,
          and(
            eq(members.organizationId, organizations.id),
            eq(members.role, "owner")
          )
        )
        .leftJoin(users, eq(users.id, members.userId))
        .where(where)
        // Organizations being deleted come last in either direction, so the
        // list can head them as one group.
        .orderBy(
          sql`${organizations.deletionScheduledFor} is not null`,
          direction(organizations[sortBy]),
          asc(organizations.id)
        )
        .limit(pageSize)
        .offset((page - 1) * pageSize),
      this.countOrganizations(where),
    ]);

    return { rows, total };
  }

  async findById(organizationId: string) {
    const [organization] = await this.txHost.tx
      .select({
        createdAt: organizations.createdAt,
        id: organizations.id,
        logo: organizations.logo,
        name: organizations.name,
        slug: organizations.slug,
      })
      .from(organizations)
      .where(eq(organizations.id, organizationId));

    return organization ?? null;
  }

  /**
   * One organization for the platform admin's page: its owner, activity and
   * what it holds. Unlike `findById`, organizations being deleted are found too.
   */
  async findDetailById(organizationId: string) {
    const since30Days = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

    const [organization] = await this.txHost.tx
      .select({
        createdAt: organizations.createdAt,
        deletionScheduledFor: organizations.deletionScheduledFor,
        id: organizations.id,
        logo: organizations.logo,
        name: organizations.name,
        slug: organizations.slug,
        timeZone: organizations.timeZone,
        owner: { email: users.email, id: users.id, name: users.name },
        ...organizationActivityColumns(),
        carrierCount: countOf(
          carriers,
          and(
            eq(carriers.organizationId, organizations.id),
            isNull(carriers.archivedAt)
          )
        ),
        completedDeliveriesLast30Days: countOf(
          deliveries,
          and(
            eq(deliveries.organizationId, organizations.id),
            eq(deliveries.status, "completed"),
            gte(deliveries.completedAt, since30Days)
          )
        ),
        customerCount: countOf(
          customers,
          and(
            eq(customers.organizationId, organizations.id),
            isNull(customers.archivedAt)
          )
        ),
        driverCount: countOf(
          rosterDrivers,
          and(
            eq(rosterDrivers.organizationId, organizations.id),
            isNull(rosterDrivers.archivedAt)
          )
        ),
      })
      .from(organizations)
      .leftJoin(
        members,
        and(
          eq(members.organizationId, organizations.id),
          eq(members.role, "owner")
        )
      )
      .leftJoin(users, eq(users.id, members.userId))
      .where(eq(organizations.id, organizationId));

    return organization ?? null;
  }

  /** Everyone in the organization: the owner first, then by name. */
  findMembers(organizationId: string) {
    return this.txHost.tx
      .select({
        email: users.email,
        id: users.id,
        image: users.image,
        joinedAt: members.createdAt,
        lastActiveAt: users.lastActiveAt,
        name: users.name,
        role: members.role,
      })
      .from(members)
      .innerJoin(users, eq(users.id, members.userId))
      .where(eq(members.organizationId, organizationId))
      .orderBy(
        desc(sql`${members.role} = 'owner'`),
        asc(users.name),
        asc(users.id)
      );
  }

  /** The organization — other than this one — already holding `slug`, if any. */
  async findOtherWithSlug(organizationId: string, slug: string) {
    const [organization] = await this.txHost.tx
      .select({ id: organizations.id })
      .from(organizations)
      .where(
        and(eq(organizations.slug, slug), ne(organizations.id, organizationId))
      );

    return organization ?? null;
  }

  /** The new organization, or `undefined` when its slug is already taken. */
  async createUnlessSlugTaken(organization: NewOrganization) {
    const [created] = await this.txHost.tx
      .insert(organizations)
      .values(organization)
      .onConflictDoNothing({ target: organizations.slug })
      .returning({
        createdAt: organizations.createdAt,
        id: organizations.id,
        logo: organizations.logo,
        name: organizations.name,
        slug: organizations.slug,
      });

    return created;
  }

  async update(organizationId: string, fields: UpdateOrganizationFields) {
    const [organization] = await this.txHost.tx
      .update(organizations)
      .set(fields)
      .where(eq(organizations.id, organizationId))
      .returning({
        createdAt: organizations.createdAt,
        id: organizations.id,
        logo: organizations.logo,
        name: organizations.name,
        slug: organizations.slug,
      });

    return organization ?? null;
  }

  /** The user behind the `owner` membership, or `null` when nobody holds it. */
  async findOwner(organizationId: string) {
    const [owner] = await this.txHost.tx
      .select({ email: users.email, id: users.id, name: users.name })
      .from(members)
      .innerJoin(users, eq(users.id, members.userId))
      .where(
        and(
          eq(members.organizationId, organizationId),
          eq(members.role, "owner")
        )
      );

    return owner ?? null;
  }

  private async countOrganizations(where?: SQL) {
    const [row] = await this.txHost.tx
      .select({ value: count() })
      .from(organizations)
      .where(where);

    return row?.value ?? 0;
  }
}

const activityMembers = alias(members, "activity_members");
const activityUsers = alias(users, "activity_users");

// Inside a raw fragment an alias renders as its bare name, so the subqueries
// name the table and its alias themselves.
const activityMembersTable = sql`${members} ${activityMembers}`;
const activityUsersTable = sql`${users} ${activityUsers}`;

/**
 * How big and how busy each organization is, as correlated subqueries so a
 * page of organizations stays one query. The aliases keep them apart from the
 * owner join on `members` and `users`.
 */
function organizationActivityColumns() {
  return {
    activeDeliveryCount: countOf(
      deliveries,
      and(
        eq(deliveries.organizationId, organizations.id),
        sql`${deliveries.status} in ('awaiting_driver', 'active')`
      )
    ),
    lastActiveAt: sql<Date | null>`(
      select max(${activityUsers.lastActiveAt})
      from ${activityMembersTable}
      inner join ${activityUsersTable} on ${activityUsers.id} = ${activityMembers.userId}
      where ${activityMembers.organizationId} = ${organizations.id}
    )`.mapWith(activityUsers.lastActiveAt),
    memberCount: countOf(
      activityMembersTable,
      eq(activityMembers.organizationId, organizations.id)
    ),
  };
}

type CountedTable =
  | SQL
  | typeof carriers
  | typeof customers
  | typeof deliveries
  | typeof rosterDrivers;

/** `(select count(*) from table where …)` as an integer column. */
function countOf(table: CountedTable, where: SQL | undefined) {
  return sql<number>`(select count(*) from ${table} where ${where})::int`;
}

function buildFilters({
  search,
  createdFrom,
  createdTo,
  deleting,
}: FindAllOrganizationsCriteria) {
  return and(
    deleting ? isNotNull(organizations.deletionRequestedAt) : undefined,
    containsText(organizations.name, search),
    atOrAfter(organizations.createdAt, createdFrom),
    atOrBefore(organizations.createdAt, createdTo)
  );
}
