import { TransactionHost } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import {
  and,
  asc,
  count,
  desc,
  eq,
  isNotNull,
  isNull,
  or,
  sql,
} from "drizzle-orm";

import { containsText } from "@/common/database/query-filters";
import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import { rosterDrivers } from "@/core/database/schemas";
import type { CustomerScope } from "@/teams/customer-scope/customer-scope";

import type { RosterDriverListQuery } from "./dto/roster-driver-list.dto";
import type {
  CreateRosterDriverInput,
  UpdateRosterDriverInput,
} from "./dto/roster-driver-write.dto";
import type { HomeBaseColumns } from "./home-base/home-base";
import {
  availabilityColumns,
  rosterDriverAvailabilityLaterals,
} from "./roster-driver-availability.sql";
import { rosterDriverHasJoined } from "./roster-driver-joined.sql";
import {
  onTimeShare,
  rosterDriverRecordLateral,
} from "./roster-driver-record.sql";
import type { RosterDriverRecordLateral } from "./roster-driver-record.sql";

type ArchiveChange = { archivedAt: Date | null };

type ProfileChanges = Omit<UpdateRosterDriverInput, "homeBase"> &
  Partial<HomeBaseColumns>;

type NewRosterDriver = Omit<CreateRosterDriverInput, "homeBase"> &
  HomeBaseColumns;

/**
 * The list's order. Sorting by a figure breaks ties by name, and a driver
 * with no on-time figure sorts last whichever way the rest run.
 */
function listOrder(
  query: Pick<RosterDriverListQuery, "sort" | "sortBy">,
  record: RosterDriverRecordLateral
) {
  const direction = query.sort === "desc" ? desc : asc;

  if (query.sortBy === "completedLoads") {
    return [direction(record.completedLoads), asc(rosterDrivers.name)];
  }

  if (query.sortBy === "onTimePercent") {
    const share = onTimeShare(record);

    return [sql`${share} is null`, direction(share), asc(rosterDrivers.name)];
  }

  return [direction(rosterDrivers.name)];
}

@Injectable()
export class RosterDriversRepository {
  constructor(
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>
  ) {}

  async create(
    organizationId: string,
    actorId: string,
    input: NewRosterDriver
  ) {
    const [driver] = await this.txHost.tx
      .insert(rosterDrivers)
      .values({ ...input, organizationId, createdBy: actorId })
      .returning({ id: rosterDrivers.id });

    if (!driver) {
      throw new Error("Roster driver insert returned no row");
    }

    return driver;
  }

  /** The driver with their availability derived now. */
  async findById(organizationId: string, id: string, scope: CustomerScope) {
    const { tx } = this.txHost;
    const laterals = rosterDriverAvailabilityLaterals(tx);

    const [driver] = await tx
      .select({
        id: rosterDrivers.id,
        organizationId: rosterDrivers.organizationId,
        name: rosterDrivers.name,
        email: rosterDrivers.email,
        phone: rosterDrivers.phone,
        truckNumber: rosterDrivers.truckNumber,
        trailerNumber: rosterDrivers.trailerNumber,
        notes: rosterDrivers.notes,
        offDutyUntil: rosterDrivers.offDutyUntil,
        hasJoined: rosterDriverHasJoined,
        homeStreet: rosterDrivers.homeStreet,
        homeCity: rosterDrivers.homeCity,
        homeRegion: rosterDrivers.homeRegion,
        homePostalCode: rosterDrivers.homePostalCode,
        homeCountry: rosterDrivers.homeCountry,
        homeLatitude: rosterDrivers.homeLatitude,
        homeLongitude: rosterDrivers.homeLongitude,
        homeGeocodeStatus: rosterDrivers.homeGeocodeStatus,
        archivedAt: rosterDrivers.archivedAt,
        createdBy: rosterDrivers.createdBy,
        createdAt: rosterDrivers.createdAt,
        updatedAt: rosterDrivers.updatedAt,
        ...availabilityColumns(laterals, scope),
      })
      .from(rosterDrivers)
      .leftJoinLateral(laterals.currentLoad, sql`true`)
      .leftJoinLateral(laterals.offeredLoad, sql`true`)
      .where(this.owned(organizationId, id))
      .limit(1);

    return driver;
  }

  /**
   * Holds the driver row until the caller's transaction ends. Assignment and
   * archive take this lock, so a driver archived concurrently cannot gain a
   * delivery.
   */
  async findByIdForUpdate(organizationId: string, id: string) {
    const [driver] = await this.txHost.tx
      .select()
      .from(rosterDrivers)
      .where(this.owned(organizationId, id))
      .limit(1)
      .for("update");

    return driver;
  }

  /** The unarchived roster driver with this (lowercased) email, if any. */
  async findActiveIdByEmail(organizationId: string, email: string) {
    const [driver] = await this.txHost.tx
      .select({ id: rosterDrivers.id })
      .from(rosterDrivers)
      .where(
        and(
          eq(rosterDrivers.organizationId, organizationId),
          eq(rosterDrivers.email, email),
          isNull(rosterDrivers.archivedAt)
        )
      )
      .limit(1);

    return driver?.id;
  }

  async list(
    organizationId: string,
    scope: CustomerScope,
    query: RosterDriverListQuery
  ) {
    const { tx } = this.txHost;
    const laterals = rosterDriverAvailabilityLaterals(tx);
    const record = rosterDriverRecordLateral(tx, scope);

    const where = and(
      eq(rosterDrivers.organizationId, organizationId),
      query.archived
        ? isNotNull(rosterDrivers.archivedAt)
        : isNull(rosterDrivers.archivedAt),
      query.availability ? eq(laterals.status, query.availability) : undefined,
      this.searchFilter(query.search)
    );

    const [data, totals] = await Promise.all([
      tx
        .select({
          id: rosterDrivers.id,
          name: rosterDrivers.name,
          email: rosterDrivers.email,
          phone: rosterDrivers.phone,
          truckNumber: rosterDrivers.truckNumber,
          trailerNumber: rosterDrivers.trailerNumber,
          offDutyUntil: rosterDrivers.offDutyUntil,
          hasJoined: rosterDriverHasJoined,
          homeCity: rosterDrivers.homeCity,
          homeRegion: rosterDrivers.homeRegion,
          archivedAt: rosterDrivers.archivedAt,
          updatedAt: rosterDrivers.updatedAt,
          completedLoads: record.completedLoads,
          onTimeStops: record.onTimeStops,
          lateStops: record.lateStops,
          ...availabilityColumns(laterals, scope),
        })
        .from(rosterDrivers)
        .leftJoinLateral(laterals.currentLoad, sql`true`)
        .leftJoinLateral(laterals.offeredLoad, sql`true`)
        // An aggregate without GROUP BY: always exactly one row per driver.
        .leftJoinLateral(record, sql`true`)
        .where(where)
        .orderBy(...listOrder(query, record), asc(rosterDrivers.id))
        .limit(query.pageSize)
        .offset((query.page - 1) * query.pageSize),
      tx
        .select({ total: count() })
        .from(rosterDrivers)
        .leftJoinLateral(laterals.currentLoad, sql`true`)
        .leftJoinLateral(laterals.offeredLoad, sql`true`)
        .where(where),
    ]);

    return { data, total: totals[0]?.total ?? 0 };
  }

  async update(
    organizationId: string,
    id: string,
    changes: ProfileChanges | ArchiveChange
  ) {
    const [driver] = await this.txHost.tx
      .update(rosterDrivers)
      .set(changes)
      .where(this.owned(organizationId, id))
      .returning({
        id: rosterDrivers.id,
        homeGeocodeStatus: rosterDrivers.homeGeocodeStatus,
      });

    return driver;
  }

  private searchFilter(search: string | undefined) {
    if (!search) {
      return;
    }

    return or(
      containsText(rosterDrivers.name, search),
      containsText(rosterDrivers.email, search),
      containsText(rosterDrivers.phone, search),
      containsText(rosterDrivers.truckNumber, search),
      containsText(rosterDrivers.trailerNumber, search)
    );
  }

  private owned(organizationId: string, id: string) {
    return and(
      eq(rosterDrivers.organizationId, organizationId),
      eq(rosterDrivers.id, id)
    );
  }
}
