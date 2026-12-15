import { Injectable } from "@nestjs/common";

import { isUniqueViolation } from "@/common/database/errors";

import {
  CarrierDriverEmailAlreadyExistsException,
  CarrierDriverNotFoundException,
} from "../carrier.exceptions";
import { CarriersService } from "../carriers.service";
import { CarrierDriversRepository } from "./carrier-drivers.repository";
import type {
  CreateCarrierDriverInput,
  UpdateCarrierDriverInput,
} from "./dto/carrier-driver.dto";

type DriverScope = { organizationId: string; carrierId: string };

/**
 * A carrier's driver address book. Every operation first resolves the carrier
 * within the active organization, so another tenant's carrier looks missing.
 * Archived carriers stay editable, like archived customers.
 */
@Injectable()
export class CarrierDriversService {
  constructor(
    private readonly carriers: CarriersService,
    private readonly drivers: CarrierDriversRepository
  ) {}

  async list(scope: DriverScope, includeArchived: boolean) {
    await this.carriers.get(scope.organizationId, scope.carrierId);

    return { data: await this.drivers.list(scope, includeArchived) };
  }

  async create(scope: DriverScope, input: CreateCarrierDriverInput) {
    await this.carriers.get(scope.organizationId, scope.carrierId);

    return withEmailConflict(() => this.drivers.create(scope, input));
  }

  update(
    scope: DriverScope,
    driverId: string,
    input: UpdateCarrierDriverInput
  ) {
    return this.write(scope, driverId, input);
  }

  archive(scope: DriverScope, driverId: string) {
    return this.write(scope, driverId, { archivedAt: new Date() });
  }

  unarchive(scope: DriverScope, driverId: string) {
    return this.write(scope, driverId, { archivedAt: null });
  }

  private async write(
    scope: DriverScope,
    driverId: string,
    changes: UpdateCarrierDriverInput | { archivedAt: Date | null }
  ) {
    await this.carriers.get(scope.organizationId, scope.carrierId);

    const driver = await withEmailConflict(() =>
      this.drivers.update(scope, driverId, changes)
    );

    if (!driver) {
      throw new CarrierDriverNotFoundException();
    }

    return driver;
  }
}

async function withEmailConflict<T>(write: () => Promise<T>): Promise<T> {
  try {
    return await write();
  } catch (error) {
    if (isUniqueViolation(error, "carrier_drivers_carrier_email_uidx")) {
      throw new CarrierDriverEmailAlreadyExistsException();
    }

    throw error;
  }
}
