import { TransactionHost } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import { normalizeCarrierNumber } from "@roadvant/shared/carriers";
import {
  and,
  asc,
  count,
  desc,
  eq,
  isNotNull,
  isNull,
  or,
  notInArray,
  sql,
} from "drizzle-orm";

import { containsText } from "@/common/database/query-filters";
import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import { carrierDrivers, carriers, deliveries } from "@/core/database/schemas";
import type { CarrierInsert } from "@/core/database/schemas";
import type { CustomerScope } from "@/teams/customer-scope/customer-scope";
import { customerInScope } from "@/teams/customer-scope/customer-scope.sql";

import { carrierOnTimeShare, carrierRecordLateral } from "./carrier-record.sql";
import type { CarrierRecordLateral } from "./carrier-record.sql";
import type { CarrierListQuery } from "./dto/carrier-list.dto";
import type {
  CreateCarrierInput,
  UpdateCarrierInput,
} from "./dto/carrier-write.dto";

type CarrierStateChange = Pick<CarrierInsert, "archivedAt" | "status">;

/**
 * The directory's order. Sorting by a figure breaks ties by name, and a
 * carrier with no on-time figure sorts last whichever way the rest run.
 */
function listOrder(
  query: Pick<CarrierListQuery, "sort" | "sortBy">,
  record: CarrierRecordLateral
) {
  const direction = query.sort === "desc" ? desc : asc;

  if (query.sortBy === "completedLoads") {
    return [direction(record.completedLoads), asc(carriers.name)];
  }

  if (query.sortBy === "onTimePercent") {
    const share = carrierOnTimeShare(record);

    return [sql`${share} is null`, direction(share), asc(carriers.name)];
  }

  return [direction(carriers.name)];
}

@Injectable()
export class CarriersRepository {
  constructor(
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>
  ) {}

  async create(
    organizationId: string,
    actorId: string,
    input: CreateCarrierInput
  ) {
    const [carrier] = await this.txHost.tx
      .insert(carriers)
      .values({ ...input, organizationId, createdBy: actorId })
      .returning();

    if (!carrier) {
      throw new Error("Carrier insert returned no row");
    }

    return carrier;
  }

  async findById(organizationId: string, id: string) {
    const [carrier] = await this.txHost.tx
      .select()
      .from(carriers)
      .where(this.owned(organizationId, id))
      .limit(1);

    return carrier ?? null;
  }

  /**
   * Holds the carrier row until the caller's transaction ends. Assignment,
   * block and archive take this lock, so a carrier blocked or archived
   * concurrently cannot gain a delivery.
   */
  async findByIdForUpdate(organizationId: string, id: string) {
    const [carrier] = await this.txHost.tx
      .select()
      .from(carriers)
      .where(this.owned(organizationId, id))
      .limit(1)
      .for("update");

    return carrier ?? null;
  }

  /** A page of the directory; load figures count only customers in `scope`. */
  async list(
    organizationId: string,
    scope: CustomerScope,
    query: CarrierListQuery
  ) {
    const record = carrierRecordLateral(this.txHost.tx, scope);

    const where = and(
      eq(carriers.organizationId, organizationId),
      query.archived
        ? isNotNull(carriers.archivedAt)
        : isNull(carriers.archivedAt),
      query.status ? eq(carriers.status, query.status) : undefined,
      this.searchFilter(query.search)
    );

    const driverCount = this.txHost.tx
      .select({ total: count() })
      .from(carrierDrivers)
      .where(
        and(
          eq(carrierDrivers.carrierId, carriers.id),
          isNull(carrierDrivers.archivedAt)
        )
      );

    const loadCount = this.txHost.tx
      .select({ total: count() })
      .from(deliveries)
      .where(
        and(
          eq(deliveries.carrierId, carriers.id),
          customerInScope(scope, deliveries.customerId),
          notInArray(deliveries.status, ["draft", "cancelled"])
        )
      );

    const [data, totals] = await Promise.all([
      this.txHost.tx
        .select({
          id: carriers.id,
          name: carriers.name,
          mcNumber: carriers.mcNumber,
          dotNumber: carriers.dotNumber,
          status: carriers.status,
          archivedAt: carriers.archivedAt,
          contactName: carriers.contactName,
          contactPhone: carriers.contactPhone,
          dispatchEmail: carriers.dispatchEmail,
          driverCount: sql<number>`(${driverCount})`.mapWith(Number),
          loadCount: sql<number>`(${loadCount})`.mapWith(Number),
          completedLoads: record.completedLoads,
          onTimeStops: record.onTimeStops,
          lateStops: record.lateStops,
          lastLoadAt: record.lastLoadAt,
          updatedAt: carriers.updatedAt,
        })
        .from(carriers)
        // An aggregate without GROUP BY: always exactly one row per carrier.
        .leftJoinLateral(record, sql`true`)
        .where(where)
        .orderBy(...listOrder(query, record), asc(carriers.id))
        .limit(query.pageSize)
        .offset((query.page - 1) * query.pageSize),
      this.txHost.tx.select({ total: count() }).from(carriers).where(where),
    ]);

    return { data, total: totals[0]?.total ?? 0 };
  }

  async update(
    organizationId: string,
    id: string,
    input: UpdateCarrierInput | CarrierStateChange
  ) {
    const [carrier] = await this.txHost.tx
      .update(carriers)
      .set(input)
      .where(this.owned(organizationId, id))
      .returning();

    return carrier ?? null;
  }

  /**
   * Name, MC or DOT. Numbers are stored as digits, so a search typed like a
   * number ("MC-012345") also matches its normalized digits.
   */
  private searchFilter(search: string | undefined) {
    if (!search) {
      return;
    }

    const digits = normalizeCarrierNumber(search);

    return or(
      containsText(carriers.name, search),
      containsText(carriers.mcNumber, search),
      containsText(carriers.dotNumber, search),
      digits ? containsText(carriers.mcNumber, digits) : undefined,
      digits ? containsText(carriers.dotNumber, digits) : undefined
    );
  }

  private owned(organizationId: string, id: string) {
    return and(
      eq(carriers.organizationId, organizationId),
      eq(carriers.id, id)
    );
  }
}
