import { Transactional } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import type { GeofenceShape } from "@roadvant/shared/geofence";

import { GeofenceShapesService } from "@/geofences/geofence-shapes.service";

import type { CreateZoneInput, UpdateZoneInput } from "./dto/zone.dto";
import {
  ZoneLimitReachedException,
  ZoneNotFoundException,
} from "./zones.exceptions";
import { ZonesRepository } from "./zones.repository";

type TruckInsideRow = Awaited<
  ReturnType<ZonesRepository["trucksInside"]>
>[number];

/**
 * The zone with the trucks inside it. An archived zone is not watched, so a
 * visit left open when it was archived does not count.
 */
function withTrucksInside<T extends { id: string; archivedAt: Date | null }>(
  zone: T,
  trucks: readonly TruckInsideRow[]
) {
  return {
    ...zone,
    trucksInside: zone.archivedAt
      ? []
      : trucks
          .filter((truck) => truck.zoneId === zone.id)
          .map(({ zoneId: _zoneId, ...truck }) => truck),
  };
}

/** Active zones per organization: every evaluation checks them, so they stay few. */
export const MAX_ACTIVE_ZONES = 200;

/**
 * Company zones (yards, rest areas, restricted areas) the geofence engine
 * watches for every tracked truck of the organization. Shapes are validated
 * by PostGIS like a facility's arrival area.
 */
@Injectable()
export class ZonesService {
  constructor(
    private readonly zones: ZonesRepository,
    private readonly shapes: GeofenceShapesService
  ) {}

  async list(organizationId: string, includeArchived: boolean) {
    const [zones, trucks] = await Promise.all([
      this.zones.list(organizationId, includeArchived),
      this.zones.trucksInside(organizationId),
    ]);

    return { data: zones.map((zone) => withTrucksInside(zone, trucks)) };
  }

  async get(organizationId: string, zoneId: string) {
    const [zone, trucks] = await Promise.all([
      this.zones.findById(organizationId, zoneId),
      this.zones.trucksInside(organizationId),
    ]);

    if (!zone) {
      throw new ZoneNotFoundException();
    }

    return withTrucksInside(zone, trucks);
  }

  /** Removes the zone for good, with the record of visits to it. */
  @Transactional()
  async delete(organizationId: string, zoneId: string) {
    if (!(await this.zones.delete(organizationId, zoneId))) {
      throw new ZoneNotFoundException();
    }
  }

  @Transactional()
  async create(
    organizationId: string,
    actorId: string,
    input: CreateZoneInput
  ) {
    await this.assertBelowLimit(organizationId);
    await this.shapes.assertSavable(input.area, null);

    const center = await this.centerFor(input.area, input.center);

    const id = await this.zones.insert(organizationId, actorId, {
      ...input,
      center,
    });

    return this.get(organizationId, id);
  }

  @Transactional()
  async update(organizationId: string, zoneId: string, input: UpdateZoneInput) {
    if (input.area) {
      await this.shapes.assertSavable(input.area, null);
    }

    // A new outline without a center gets its label point; a circle keeps its center.
    const center =
      input.area?.kind === "outline" && !input.center
        ? await this.shapes.labelPoint(input.area.outline)
        : input.center;

    if (
      !(await this.zones.update(organizationId, zoneId, { ...input, center }))
    ) {
      throw new ZoneNotFoundException();
    }

    return this.get(organizationId, zoneId);
  }

  @Transactional()
  async archive(organizationId: string, zoneId: string) {
    if (
      !(await this.zones.update(organizationId, zoneId, {
        archivedAt: new Date(),
      }))
    ) {
      throw new ZoneNotFoundException();
    }

    return this.get(organizationId, zoneId);
  }

  @Transactional()
  async unarchive(organizationId: string, zoneId: string) {
    await this.get(organizationId, zoneId);
    await this.assertBelowLimit(organizationId);
    await this.zones.update(organizationId, zoneId, { archivedAt: null });

    return this.get(organizationId, zoneId);
  }

  private async assertBelowLimit(organizationId: string) {
    if (
      (await this.zones.countActiveForUpdate(organizationId)) >=
      MAX_ACTIVE_ZONES
    ) {
      throw new ZoneLimitReachedException(MAX_ACTIVE_ZONES);
    }
  }

  /** The given center, or a point inside an outline when none was given. */
  private centerFor(
    area: GeofenceShape,
    center?: { latitude: number; longitude: number }
  ) {
    if (center) {
      return Promise.resolve(center);
    }

    if (area.kind === "outline") {
      return this.shapes.labelPoint(area.outline);
    }

    // The request schema requires a center for a circle.
    throw new Error("A circular zone was saved without a center");
  }
}
