import { TransactionHost } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import {
  and,
  asc,
  count,
  desc,
  eq,
  getTableColumns,
  isNotNull,
  isNull,
  sql,
} from "drizzle-orm";

import { containsText } from "@/common/database/query-filters";
import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import { customers } from "@/core/database/schemas";
import type { CustomerScope } from "@/teams/customer-scope/customer-scope";
import { customerInScope } from "@/teams/customer-scope/customer-scope.sql";
import {
  customerHasNoTeam,
  customerOnTeam,
  customerTeamsJson,
} from "@/teams/team-summary.sql";

import {
  customerOnTimeShare,
  customerRecordLateral,
} from "./customer-record.sql";
import type { CustomerRecordLateral } from "./customer-record.sql";
import type { CustomerListQuery } from "./dto/customer-list.dto";
import type {
  CreateCustomerInput,
  UpdateCustomerInput,
} from "./dto/customer-write.dto";

/**
 * The directory's order. Sorting by a figure breaks ties by name, and a
 * customer with no on-time figure or no load sorts last whichever way the
 * rest run.
 */
function listOrder(
  query: Pick<CustomerListQuery, "sort" | "sortBy">,
  record: CustomerRecordLateral
) {
  const direction = query.sort === "desc" ? desc : asc;

  if (query.sortBy === "loadCount") {
    return [direction(record.loadCount), asc(customers.name)];
  }

  if (query.sortBy === "onTimePercent") {
    const share = customerOnTimeShare(record);

    return [sql`${share} is null`, direction(share), asc(customers.name)];
  }

  if (query.sortBy === "lastLoadAt") {
    return [
      sql`${record.lastLoadAt} is null`,
      direction(record.lastLoadAt),
      asc(customers.name),
    ];
  }

  return [direction(customers.name)];
}

@Injectable()
export class CustomersRepository {
  constructor(
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>
  ) {}

  async create(
    organizationId: string,
    actorId: string,
    input: Omit<CreateCustomerInput, "teamIds">
  ) {
    const [customer] = await this.txHost.tx
      .insert(customers)
      .values({
        ...input,
        organizationId,
        createdBy: actorId,
      })
      .returning();

    if (!customer) {
      throw new Error("Customer insert returned no row");
    }

    return customer;
  }

  async findById(organizationId: string, id: string) {
    const [customer] = await this.txHost.tx
      .select()
      .from(customers)
      .where(
        and(eq(customers.organizationId, organizationId), eq(customers.id, id))
      )
      .limit(1);

    return customer ?? null;
  }

  /**
   * Holds the customer row until the caller's transaction ends. Assignment and
   * archive use this lock to ensure an archived customer cannot gain a delivery.
   * With a scope, a customer outside it is treated as missing.
   */
  async findByIdForUpdate(
    organizationId: string,
    id: string,
    scope?: CustomerScope
  ) {
    const [customer] = await this.txHost.tx
      .select()
      .from(customers)
      .where(
        and(
          eq(customers.organizationId, organizationId),
          eq(customers.id, id),
          scope ? customerInScope(scope, customers.id) : undefined
        )
      )
      .limit(1)
      .for("update");

    return customer ?? null;
  }

  /** A page of the directory, each customer with its all-time record. */
  async list(
    organizationId: string,
    scope: CustomerScope,
    query: CustomerListQuery
  ) {
    const record = customerRecordLateral(this.txHost.tx);

    const where = and(
      eq(customers.organizationId, organizationId),
      customerInScope(scope, customers.id),
      query.status === "archived"
        ? isNotNull(customers.archivedAt)
        : isNull(customers.archivedAt),
      containsText(customers.name, query.search),
      query.teamId
        ? customerOnTeam(customers.organizationId, customers.id, query.teamId)
        : undefined,
      query.withoutTeam
        ? customerHasNoTeam(customers.organizationId, customers.id)
        : undefined
    );

    const [data, totals] = await Promise.all([
      this.txHost.tx
        .select({
          ...getTableColumns(customers),
          teams: customerTeamsJson(customers.organizationId, customers.id),
          loadCount: record.loadCount,
          openLoads: record.openLoads,
          onTimeStops: record.onTimeStops,
          lateStops: record.lateStops,
          lastLoadAt: record.lastLoadAt,
        })
        .from(customers)
        // An aggregate without GROUP BY: always exactly one row per customer.
        .leftJoinLateral(record, sql`true`)
        .where(where)
        .orderBy(...listOrder(query, record), asc(customers.id))
        .limit(query.pageSize)
        .offset((query.page - 1) * query.pageSize),
      this.txHost.tx.select({ total: count() }).from(customers).where(where),
    ]);

    return { data, total: totals[0]?.total ?? 0 };
  }

  async update(
    organizationId: string,
    id: string,
    input: UpdateCustomerInput | { archivedAt: Date | null }
  ) {
    const [customer] = await this.txHost.tx
      .update(customers)
      .set(input)
      .where(
        and(eq(customers.organizationId, organizationId), eq(customers.id, id))
      )
      .returning();

    return customer ?? null;
  }
}
