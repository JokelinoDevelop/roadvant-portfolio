import { TransactionHost } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import { and, asc, eq, isNull, sql } from "drizzle-orm";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import { carrierDrivers } from "@/core/database/schemas";

import type {
  CreateCarrierDriverInput,
  UpdateCarrierDriverInput,
} from "./dto/carrier-driver.dto";

type DriverScope = { organizationId: string; carrierId: string };

@Injectable()
export class CarrierDriversRepository {
  constructor(
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>
  ) {}

  /** Current drivers by name, then archived ones when included. */
  list({ organizationId, carrierId }: DriverScope, includeArchived: boolean) {
    return this.txHost.tx
      .select()
      .from(carrierDrivers)
      .where(
        and(
          eq(carrierDrivers.organizationId, organizationId),
          eq(carrierDrivers.carrierId, carrierId),
          includeArchived ? undefined : isNull(carrierDrivers.archivedAt)
        )
      )
      .orderBy(
        sql`${carrierDrivers.archivedAt} IS NOT NULL`,
        asc(carrierDrivers.name),
        asc(carrierDrivers.id)
      );
  }

  async create(scope: DriverScope, input: CreateCarrierDriverInput) {
    const [driver] = await this.txHost.tx
      .insert(carrierDrivers)
      .values({ ...input, ...scope })
      .returning();

    if (!driver) {
      throw new Error("Carrier driver insert returned no row");
    }

    return driver;
  }

  async update(
    scope: DriverScope,
    driverId: string,
    changes: UpdateCarrierDriverInput | { archivedAt: Date | null }
  ) {
    const [driver] = await this.txHost.tx
      .update(carrierDrivers)
      .set(changes)
      .where(
        and(
          eq(carrierDrivers.organizationId, scope.organizationId),
          eq(carrierDrivers.carrierId, scope.carrierId),
          eq(carrierDrivers.id, driverId)
        )
      )
      .returning();

    return driver ?? null;
  }
}
