import { Injectable } from "@nestjs/common";

import type { CustomerScope } from "@/teams/customer-scope/customer-scope";

import { DeliveryScheduleRepository } from "./delivery-schedule.repository";
import type { DeliveryScheduleRow } from "./delivery-schedule.repository";
import type {
  DeliveryScheduleQuery,
  DeliveryScheduleResponseInput,
} from "./dto/delivery-schedule.dto";
import { scheduleAssignment } from "./schedule-assignment";

type ScheduledLoad = DeliveryScheduleResponseInput["data"][number];

/** The loads of a range of days, placed in time and on a driver. */
@Injectable()
export class DeliveryScheduleService {
  constructor(private readonly repository: DeliveryScheduleRepository) {}

  async find(
    organizationId: string,
    viewerId: string,
    customerScope: CustomerScope,
    query: DeliveryScheduleQuery
  ): Promise<DeliveryScheduleResponseInput> {
    const timeZone = await this.repository.findTimeZone(organizationId);

    const rows = await this.repository.findLoads(
      organizationId,
      viewerId,
      customerScope,
      query,
      timeZone
    );

    const data = rows.flatMap((row) => {
      const load = toScheduledLoad(row);

      return load ? [load] : [];
    });

    const drivers = await this.repository.findDrivers(organizationId, [
      ...new Set(
        data.flatMap(({ assignment }) =>
          assignment.kind === "driver" ? [assignment.rosterDriverId] : []
        )
      ),
    ]);

    return { data, drivers, timeZone };
  }
}

function toScheduledLoad(row: DeliveryScheduleRow): ScheduledLoad | null {
  // The query selects neither; the narrowing is for the response's type.
  if (row.status === "cancelled" || row.startAt === null) {
    return null;
  }

  const assignment = scheduleAssignment(row);

  // A closed load nobody ran has no row to sit on.
  if (row.status === "completed" && assignment.kind === "unassigned") {
    return null;
  }

  let lateness: ScheduledLoad["lateness"] = null;

  if (row.late) {
    lateness = "late";
  } else if (row.runningLate) {
    lateness = "running_late";
  }

  return {
    assignment,
    customer: { id: row.customerId, name: row.customerName },
    destination: { city: row.destinationCity, region: row.destinationRegion },
    endAt: row.endAt,
    id: row.id,
    lateness,
    loadNumber: row.loadNumber,
    origin: { city: row.originCity, region: row.originRegion },
    startAt: row.startAt,
    status: row.status,
  };
}
