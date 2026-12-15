import { TransactionHost } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import {
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  inArray,
  isNull,
  lte,
  ne,
  or,
  sql,
} from "drizzle-orm";
import type { SQL } from "drizzle-orm";

import { containsText } from "@/common/database/query-filters";
import { daysAgo } from "@/common/utils/date";
import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import { members, organizations, users } from "@/core/database/schemas";

import type { ICountUsersQuery } from "./dto/count-users.dto";
import { ICreateUser } from "./dto/create-user.dto";
import type { IFindAllUsersQuery } from "./dto/find-all-users.dto";
import { IUpdateUser } from "./dto/update-user.dto";
import { IFindAllUsersScope } from "./users.types";

/** The columns `GET /users` returns, before memberships are added. */
const USER_LIST_COLUMNS = {
  banExpires: users.banExpires,
  banReason: users.banReason,
  banned: users.banned,
  createdAt: users.createdAt,
  email: users.email,
  emailVerified: users.emailVerified,
  id: users.id,
  image: users.image,
  lastActiveAt: users.lastActiveAt,
  name: users.name,
  role: users.role,
  updatedAt: users.updatedAt,
};

@Injectable()
export class UsersRepository {
  constructor(
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>
  ) {}

  async create(dto: ICreateUser) {
    const [user] = await this.txHost.tx
      .insert(users)
      .values({
        email: dto.email,
        name: dto.name,
        role: dto.role,
      })
      .returning();

    return user;
  }

  /** One page of users, and the total the filters match. */
  async findAll(query: IFindAllUsersQuery, scope: IFindAllUsersScope) {
    const { page, pageSize, sort, sortBy } = query;

    const direction = sort === "desc" ? desc : asc;
    const where = buildFilters(query, scope);

    const [rows, total] = await Promise.all([
      this.txHost.tx
        .select(USER_LIST_COLUMNS)
        .from(users)
        .where(where)
        // Never-active users sort after everyone else in either direction;
        // `id` breaks ties so a row can't straddle two pages when the sorted
        // column repeats.
        .orderBy(
          sql`${users[sortBy]} is null`,
          direction(users[sortBy]),
          asc(users.id)
        )
        .limit(pageSize)
        .offset((page - 1) * pageSize),
      this.countUsers(where),
    ]);

    return { rows, total };
  }

  /** One directory user, if they exist and this admin may see them. */
  async findListItemById(id: string, scope: IFindAllUsersScope) {
    const [row] = await this.txHost.tx
      .select(USER_LIST_COLUMNS)
      .from(users)
      .where(
        and(
          eq(users.id, id),
          isNull(users.deletionRequestedAt),
          rolesVisibleTo(scope)
        )
      )
      .limit(1);

    return row ?? null;
  }

  /** The organizations each of these users belongs to, by organization name. */
  findMembershipsByUserIds(userIds: string[]) {
    if (userIds.length === 0) {
      return Promise.resolve([]);
    }

    return this.txHost.tx
      .select({
        userId: members.userId,
        id: organizations.id,
        logo: organizations.logo,
        name: organizations.name,
        role: members.role,
      })
      .from(members)
      .innerJoin(organizations, eq(organizations.id, members.organizationId))
      .where(inArray(members.userId, userIds))
      .orderBy(asc(organizations.name), asc(organizations.id));
  }

  async updateById(id: string, dto: IUpdateUser) {
    const [user] = await this.txHost.tx
      .update(users)
      .set({
        email: dto.email,
        name: dto.name,
        role: dto.role,
      })
      .where(eq(users.id, id))
      .returning();

    return user ?? null;
  }

  /** A user who is not deleted or being deleted. */
  async findById(id: string) {
    const [user] = await this.txHost.tx
      .select()
      .from(users)
      .where(and(eq(users.id, id), isNull(users.deletionRequestedAt)))
      .limit(1);

    return user ?? null;
  }

  async findByEmail(email: string) {
    const [user] = await this.txHost.tx
      .select()
      .from(users)
      .where(eq(users.email, email))
      .limit(1);

    return user ?? null;
  }

  /**
   * How many users fall in each group the directory has a tab for, under the
   * list's own search and visibility rules, in one table scan.
   */
  async countByGroup(query: ICountUsersQuery, scope: IFindAllUsersScope) {
    const [row] = await this.txHost.tx
      .select({
        activeLast7Days: countWhere(gte(users.lastActiveAt, daysAgo(7))),
        admins: countWhere(inArray(users.role, ["admin", "superadmin"])),
        banned: countWhere(eq(users.banned, true)),
        total: count(),
        unverified: countWhere(eq(users.emailVerified, false)),
      })
      .from(users)
      .where(buildFilters(query, scope));

    return row ?? null;
  }

  private async countUsers(where?: SQL) {
    const [row] = await this.txHost.tx
      .select({ value: count() })
      .from(users)
      .where(where);

    return row?.value ?? 0;
  }
}

/** The filters the list and its counts share, so their numbers agree. */
type UserFilters = Pick<
  IFindAllUsersQuery,
  | "activeWithinDays"
  | "createdFrom"
  | "createdTo"
  | "excludeSelf"
  | "roles"
  | "search"
  | "status"
  | "verified"
>;

function buildFilters(query: UserFilters, scope: IFindAllUsersScope) {
  const {
    activeWithinDays,
    roles,
    search,
    createdFrom,
    createdTo,
    excludeSelf,
    status,
    verified,
  } = query;

  // Deleted accounts keep a nameplate row for business records only.
  const conditions: SQL[] = [isNull(users.deletionRequestedAt)];

  if (roles && roles.length > 0) {
    conditions.push(inArray(users.role, roles));
  }

  if (search) {
    const matches = or(
      containsText(users.name, search),
      containsText(users.email, search)
    );

    if (matches) {
      conditions.push(matches);
    }
  }

  if (createdFrom) {
    conditions.push(gte(users.createdAt, new Date(createdFrom)));
  }

  if (createdTo) {
    conditions.push(lte(users.createdAt, new Date(createdTo)));
  }

  if (activeWithinDays) {
    conditions.push(gte(users.lastActiveAt, daysAgo(activeWithinDays)));
  }

  if (verified) {
    conditions.push(eq(users.emailVerified, verified === "verified"));
  }

  if (status) {
    const filter =
      status === "banned"
        ? eq(users.banned, true)
        : or(eq(users.banned, false), isNull(users.banned));

    if (filter) {
      conditions.push(filter);
    }
  }

  const visibleRoles = rolesVisibleTo(scope);

  if (visibleRoles) {
    conditions.push(visibleRoles);
  }

  if (excludeSelf) {
    conditions.push(ne(users.id, scope.loggedUserId));
  }

  return and(...conditions);
}

/** An admin sees ordinary users only; a superadmin sees everyone. */
function rolesVisibleTo(scope: IFindAllUsersScope) {
  return scope.loggedUserRole === "admin"
    ? inArray(users.role, ["user"])
    : undefined;
}

/** Aggregate counting only the rows matching `condition`, within one scan. */
function countWhere(condition: SQL | undefined): SQL<number> {
  return sql<number>`count(*) filter (where ${condition ?? sql`true`})`.mapWith(
    Number
  );
}
