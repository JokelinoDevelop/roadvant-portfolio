import { TransactionHost } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import type { GeofenceShape } from "@roadvant/shared/geofence";
import { and, asc, eq, inArray, isNotNull, isNull, sql } from "drizzle-orm";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import {
  deliveries,
  deliveryTrackingSessions,
  organizations,
  organizationZones,
  rosterDrivers,
  users,
  zoneVisits,
} from "@/core/database/schemas";
import {
  arrivalAreaValues,
  requiredAreaShape,
} from "@/geofences/arrival-area.sql";

const ZONE_COLUMNS = {
  id: organizationZones.id,
  name: organizationZones.name,
  kind: organizationZones.kind,
  center: {
    latitude: organizationZones.latitude,
    longitude: organizationZones.longitude,
  },
  // A zone always has a shape (check constraint), so null never comes back.
  area: requiredAreaShape(organizationZones),
  notifyOnEnter: organizationZones.notifyOnEnter,
  notifyOnExit: organizationZones.notifyOnExit,
  archivedAt: organizationZones.archivedAt,
  createdAt: organizationZones.createdAt,
  updatedAt: organizationZones.updatedAt,
};

type ZoneFields = {
  name?: string;
  kind?: (typeof organizationZones.kind.enumValues)[number];
  notifyOnEnter?: boolean;
  notifyOnExit?: boolean;
  area?: GeofenceShape;
  center?: { latitude: number; longitude: number };
};

function zoneValues({ area, center, ...fields }: ZoneFields) {
  const values: Partial<typeof organizationZones.$inferInsert> = { ...fields };

  if (center) {
    values.latitude = center.latitude;
    values.longitude = center.longitude;
  }

  if (area) {
    Object.assign(values, arrivalAreaValues(area));
  }

  return values;
}

@Injectable()
export class ZonesRepository {
  constructor(
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>
  ) {}

  list(organizationId: string, includeArchived: boolean) {
    return this.txHost.tx
      .select(ZONE_COLUMNS)
      .from(organizationZones)
      .where(
        and(
          eq(organizationZones.organizationId, organizationId),
          includeArchived ? undefined : isNull(organizationZones.archivedAt)
        )
      )
      .orderBy(
        sql`${organizationZones.archivedAt} IS NOT NULL`,
        asc(organizationZones.name),
        asc(organizationZones.id)
      );
  }

  async findById(organizationId: string, zoneId: string) {
    const [zone] = await this.txHost.tx
      .select(ZONE_COLUMNS)
      .from(organizationZones)
      .where(
        and(
          eq(organizationZones.organizationId, organizationId),
          eq(organizationZones.id, zoneId)
        )
      );

    return zone ?? null;
  }

  /**
   * Active zones of the organization, counted under a lock on the organization
   * row so concurrent creates serialize and cannot both pass the zone limit.
   */
  async countActiveForUpdate(organizationId: string) {
    await this.txHost.tx
      .select({ id: organizations.id })
      .from(organizations)
      .where(eq(organizations.id, organizationId))
      .for("update");

    const rows = await this.txHost.tx
      .select({ id: organizationZones.id })
      .from(organizationZones)
      .where(
        and(
          eq(organizationZones.organizationId, organizationId),
          isNull(organizationZones.archivedAt)
        )
      );

    return rows.length;
  }

  async insert(
    organizationId: string,
    createdBy: string,
    fields: Required<Pick<ZoneFields, "name" | "kind" | "area" | "center">> &
      ZoneFields
  ) {
    const [zone] = await this.txHost.tx
      .insert(organizationZones)
      .values({
        organizationId,
        createdBy,
        name: fields.name,
        kind: fields.kind,
        latitude: fields.center.latitude,
        longitude: fields.center.longitude,
        notifyOnEnter: fields.notifyOnEnter ?? false,
        notifyOnExit: fields.notifyOnExit ?? false,
        ...arrivalAreaValues(fields.area),
      })
      .returning({ id: organizationZones.id });

    if (!zone) {
      throw new Error("Zone insert returned no row");
    }

    return zone.id;
  }

  async update(
    organizationId: string,
    zoneId: string,
    changes: ZoneFields | { archivedAt: Date | null }
  ) {
    const [zone] = await this.txHost.tx
      .update(organizationZones)
      .set("archivedAt" in changes ? changes : zoneValues(changes))
      .where(
        and(
          eq(organizationZones.organizationId, organizationId),
          eq(organizationZones.id, zoneId)
        )
      )
      .returning({ id: organizationZones.id });

    return zone?.id ?? null;
  }

  /**
   * The trucks inside each of the organization's zones right now: a confirmed
   * visit not yet exited, on a tracking session still running for an open
   * load. The same rule puts a truck in a restricted zone under Needs
   * attention. One row per load and zone, from its earliest open visit.
   */
  trucksInside(organizationId: string) {
    return this.txHost.tx
      .select({
        zoneId: zoneVisits.zoneId,
        deliveryId: zoneVisits.deliveryId,
        loadNumber: deliveries.loadNumber,
        truckNumber: deliveries.truckNumber,
        // A driver account on the organization's roster goes by its roster name.
        driverName: sql<
          string | null
        >`max(coalesce(${rosterDrivers.name}, ${users.name}))`,
        enteredAt: sql<Date>`min(${zoneVisits.enteredAt})`.mapWith(
          (value: string | Date) => new Date(value)
        ),
      })
      .from(zoneVisits)
      .innerJoin(
        deliveries,
        and(
          eq(deliveries.organizationId, zoneVisits.organizationId),
          eq(deliveries.id, zoneVisits.deliveryId)
        )
      )
      .innerJoin(
        deliveryTrackingSessions,
        eq(deliveryTrackingSessions.id, zoneVisits.sessionId)
      )
      .leftJoin(users, eq(users.id, deliveryTrackingSessions.driverId))
      .leftJoin(
        rosterDrivers,
        and(
          eq(rosterDrivers.organizationId, zoneVisits.organizationId),
          eq(rosterDrivers.email, sql`lower(${users.email})`)
        )
      )
      .where(
        and(
          eq(zoneVisits.organizationId, organizationId),
          isNotNull(zoneVisits.confirmedAt),
          isNull(zoneVisits.exitedAt),
          isNull(deliveryTrackingSessions.endedAt),
          inArray(deliveries.status, ["awaiting_driver", "active"])
        )
      )
      .groupBy(
        zoneVisits.zoneId,
        zoneVisits.deliveryId,
        deliveries.loadNumber,
        deliveries.truckNumber
      )
      .orderBy(sql`min(${zoneVisits.enteredAt})`);
  }

  /**
   * Deletes a zone and, by cascade, the record of trucks' visits to it.
   * Notifications keep the zone's name in their own payload.
   */
  async delete(organizationId: string, zoneId: string) {
    const [zone] = await this.txHost.tx
      .delete(organizationZones)
      .where(
        and(
          eq(organizationZones.organizationId, organizationId),
          eq(organizationZones.id, zoneId)
        )
      )
      .returning({ id: organizationZones.id });

    return zone?.id ?? null;
  }
}
