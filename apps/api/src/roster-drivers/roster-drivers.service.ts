import { Transactional } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";

import { percentage } from "@/analytics/analytics.helpers";
import { isUniqueViolation } from "@/common/database/errors";
import { buildPaginatedResponse } from "@/common/schemas/pagination.schema";
import type { RosterDriver } from "@/core/database/schemas";
import { GeocodeStatus } from "@/core/geocoding/geocodable-address";
import { GeocodingScheduler } from "@/core/geocoding/geocoding.scheduler";
import { ALL_CUSTOMERS_SCOPE } from "@/teams/customer-scope/customer-scope";
import type { CustomerScope } from "@/teams/customer-scope/customer-scope";

import type { RosterDriverListQuery } from "./dto/roster-driver-list.dto";
import type { RosterDriverResponseInput } from "./dto/roster-driver-read.dto";
import type {
  CreateRosterDriverInput,
  UpdateRosterDriverInput,
} from "./dto/roster-driver-write.dto";
import { homeBaseColumnsFor } from "./home-base/home-base";
import type { HomeBaseColumns } from "./home-base/home-base";
import { RosterDriverPolicy } from "./policies/roster-driver.policy";
import { toAvailability } from "./roster-driver-availability.sql";
import {
  RosterDriverEmailAlreadyExistsException,
  RosterDriverNotFoundException,
} from "./roster-driver.exceptions";
import { RosterDriversRepository } from "./roster-drivers.repository";

/**
 * The organization's own drivers. Availability is derived from their open
 * loads on every read; nothing about it is stored. A new or re-addressed
 * home base is geocoded after the write commits.
 */
@Injectable()
export class RosterDriversService {
  constructor(
    private readonly repository: RosterDriversRepository,
    private readonly policy: RosterDriverPolicy,
    private readonly geocoding: GeocodingScheduler
  ) {}

  async create(
    organizationId: string,
    actorId: string,
    input: CreateRosterDriverInput
  ) {
    const { homeBase, ...profile } = input;
    const homeBaseColumns = homeBaseColumnsFor(undefined, homeBase ?? null);

    const { id } = await withEmailConflict(() =>
      this.repository.create(organizationId, actorId, {
        ...profile,
        ...homeBaseColumns,
      })
    );

    await this.scheduleHomeGeocoding({ id, ...homeBaseColumns });

    // A new driver runs no load yet, so no load can be hidden.
    return this.get(organizationId, id, ALL_CUSTOMERS_SCOPE);
  }

  async list(
    organizationId: string,
    scope: CustomerScope,
    query: RosterDriverListQuery
  ) {
    const { data, total } = await this.repository.list(
      organizationId,
      scope,
      query
    );

    const drivers = data.map((row) => ({
      id: row.id,
      name: row.name,
      email: row.email,
      phone: row.phone,
      truckNumber: row.truckNumber,
      trailerNumber: row.trailerNumber,
      offDutyUntil: row.offDutyUntil,
      hasJoined: row.hasJoined,
      // A saved home base always has a city and a region.
      homeBase:
        row.homeCity !== null && row.homeRegion !== null
          ? { city: row.homeCity, region: row.homeRegion }
          : null,
      completedLoads: row.completedLoads,
      onTimePercent: percentage(
        row.onTimeStops,
        row.onTimeStops + row.lateStops
      ),
      archivedAt: row.archivedAt,
      availability: toAvailability(row),
      updatedAt: row.updatedAt,
    }));

    return buildPaginatedResponse(drivers, { ...query, total });
  }

  /** The driver; a load outside `scope` shows in availability without its id. */
  async get(
    organizationId: string,
    id: string,
    scope: CustomerScope
  ): Promise<RosterDriverResponseInput> {
    const row = await this.repository.findById(organizationId, id, scope);

    if (!row) {
      throw new RosterDriverNotFoundException();
    }

    return {
      id: row.id,
      organizationId: row.organizationId,
      name: row.name,
      email: row.email,
      phone: row.phone,
      truckNumber: row.truckNumber,
      trailerNumber: row.trailerNumber,
      notes: row.notes,
      offDutyUntil: row.offDutyUntil,
      hasJoined: row.hasJoined,
      homeBase: toHomeBase(row),
      archivedAt: row.archivedAt,
      availability: toAvailability(row),
      createdBy: row.createdBy,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }

  async update(
    organizationId: string,
    id: string,
    scope: CustomerScope,
    input: UpdateRosterDriverInput
  ) {
    const updated = await withEmailConflict(() =>
      this.applyUpdate(organizationId, id, input)
    );

    await this.scheduleHomeGeocoding(updated);

    return this.get(organizationId, id, scope);
  }

  archive(organizationId: string, id: string, scope: CustomerScope) {
    return this.changeArchived(organizationId, id, scope, new Date());
  }

  /** The worker skips archived drivers, so a home base still pending is queued again. */
  async unarchive(organizationId: string, id: string, scope: CustomerScope) {
    const driver = await this.changeArchived(organizationId, id, scope, null);

    if (driver.homeBase?.geocodeStatus === GeocodeStatus.Pending) {
      await this.geocoding.schedule("roster_driver_home", [id]);
    }

    return driver;
  }

  /**
   * Locks the organization's roster driver and rejects archived ones. Call
   * inside the delivery write transaction so the lock is held through the
   * assignment; archive takes the same lock.
   */
  async lockAssignableForDelivery(
    organizationId: string,
    id: string
  ): Promise<RosterDriver> {
    const driver = await this.repository.findByIdForUpdate(organizationId, id);

    if (!driver) {
      throw new RosterDriverNotFoundException();
    }

    this.policy.assertAssignableToDelivery(driver);

    return driver;
  }

  /** The unarchived roster driver a lowercased email belongs to, if any. */
  findActiveIdByEmail(organizationId: string, email: string) {
    return this.repository.findActiveIdByEmail(organizationId, email);
  }

  /**
   * Writes the changes; a home base change reads the previous address under
   * the row lock, so its geocoding follows the latest address.
   */
  @Transactional()
  private async applyUpdate(
    organizationId: string,
    id: string,
    input: UpdateRosterDriverInput
  ) {
    const { homeBase, ...profile } = input;

    if (homeBase === undefined) {
      return this.updated(
        await this.repository.update(organizationId, id, profile)
      );
    }

    const previous = await this.repository.findByIdForUpdate(
      organizationId,
      id
    );

    if (!previous) {
      throw new RosterDriverNotFoundException();
    }

    return this.updated(
      await this.repository.update(organizationId, id, {
        ...profile,
        ...homeBaseColumnsFor(previous, homeBase),
      })
    );
  }

  private updated<T>(driver: T | undefined): T {
    if (!driver) {
      throw new RosterDriverNotFoundException();
    }

    return driver;
  }

  /** Call only after the write committed. */
  private async scheduleHomeGeocoding(
    driver: { id: string } & Pick<HomeBaseColumns, "homeGeocodeStatus">
  ) {
    if (driver.homeGeocodeStatus === GeocodeStatus.Pending) {
      await this.geocoding.schedule("roster_driver_home", [driver.id]);
    }
  }

  /** Idempotent archive change under the row lock assignment uses. */
  @Transactional()
  private async changeArchived(
    organizationId: string,
    id: string,
    scope: CustomerScope,
    archivedAt: Date | null
  ) {
    const driver = await this.repository.findByIdForUpdate(organizationId, id);

    if (!driver) {
      throw new RosterDriverNotFoundException();
    }

    if ((driver.archivedAt === null) !== (archivedAt === null)) {
      await this.repository.update(organizationId, id, { archivedAt });
    }

    return this.get(organizationId, id, scope);
  }
}

function toHomeBase(columns: HomeBaseColumns) {
  const {
    homeStreet,
    homeCity,
    homeRegion,
    homePostalCode,
    homeCountry,
    homeGeocodeStatus,
  } = columns;

  if (
    homeCity === null ||
    homeRegion === null ||
    homeCountry === null ||
    homeGeocodeStatus === null
  ) {
    return null;
  }

  return {
    street: homeStreet,
    city: homeCity,
    region: homeRegion,
    postalCode: homePostalCode,
    country: homeCountry,
    geocodeStatus: homeGeocodeStatus,
    latitude: columns.homeLatitude,
    longitude: columns.homeLongitude,
  };
}

async function withEmailConflict<T>(write: () => Promise<T>): Promise<T> {
  try {
    return await write();
  } catch (error) {
    if (isUniqueViolation(error, "roster_drivers_organization_email_uidx")) {
      throw new RosterDriverEmailAlreadyExistsException();
    }

    throw error;
  }
}
