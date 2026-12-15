import { Transactional } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";

import { percentage } from "@/analytics/analytics.helpers";
import { isUniqueViolation } from "@/common/database/errors";
import { buildPaginatedResponse } from "@/common/schemas/pagination.schema";
import type { Carrier, CarrierInsert } from "@/core/database/schemas";
import type { CustomerScope } from "@/teams/customer-scope/customer-scope";

import {
  CarrierNotFoundException,
  CarrierNumberAlreadyExistsException,
} from "./carrier.exceptions";
import { CarriersRepository } from "./carriers.repository";
import type { CarrierListQuery } from "./dto/carrier-list.dto";
import type {
  CreateCarrierInput,
  UpdateCarrierInput,
} from "./dto/carrier-write.dto";
import { CarrierPolicy } from "./policies/carrier.policy";

type CarrierState = Pick<CarrierInsert, "archivedAt" | "status">;

@Injectable()
export class CarriersService {
  constructor(
    private readonly carriersRepository: CarriersRepository,
    private readonly carrierPolicy: CarrierPolicy
  ) {}

  create(organizationId: string, actorId: string, input: CreateCarrierInput) {
    return withNumberConflicts(() =>
      this.carriersRepository.create(organizationId, actorId, input)
    );
  }

  async list(
    organizationId: string,
    scope: CustomerScope,
    query: CarrierListQuery
  ) {
    const { data, total } = await this.carriersRepository.list(
      organizationId,
      scope,
      query
    );

    const listedCarriers = data.map((row) => ({
      id: row.id,
      name: row.name,
      mcNumber: row.mcNumber,
      dotNumber: row.dotNumber,
      status: row.status,
      archivedAt: row.archivedAt,
      contactName: row.contactName,
      contactPhone: row.contactPhone,
      dispatchEmail: row.dispatchEmail,
      driverCount: row.driverCount,
      loadCount: row.loadCount,
      completedLoads: row.completedLoads,
      onTimePercent: percentage(
        row.onTimeStops,
        row.onTimeStops + row.lateStops
      ),
      lastLoadAt: row.lastLoadAt,
      updatedAt: row.updatedAt,
    }));

    return buildPaginatedResponse(listedCarriers, { ...query, total });
  }

  async get(organizationId: string, id: string): Promise<Carrier> {
    const carrier = await this.carriersRepository.findById(organizationId, id);

    if (!carrier) {
      throw new CarrierNotFoundException();
    }

    return carrier;
  }

  async update(
    organizationId: string,
    id: string,
    input: UpdateCarrierInput
  ): Promise<Carrier> {
    const carrier = await withNumberConflicts(() =>
      this.carriersRepository.update(organizationId, id, input)
    );

    if (!carrier) {
      throw new CarrierNotFoundException();
    }

    return carrier;
  }

  block(organizationId: string, id: string) {
    return this.changeState(organizationId, id, { status: "blocked" });
  }

  unblock(organizationId: string, id: string) {
    return this.changeState(organizationId, id, { status: "active" });
  }

  archive(organizationId: string, id: string) {
    return this.changeState(organizationId, id, { archivedAt: new Date() });
  }

  unarchive(organizationId: string, id: string) {
    return this.changeState(organizationId, id, { archivedAt: null });
  }

  /**
   * Locks the organization's carrier and rejects blocked or archived ones.
   * Call inside the delivery write transaction so the lock is held through
   * the assignment; block and archive take the same lock.
   */
  async lockCarrierAndValidateForDelivery(
    organizationId: string,
    carrierId: string
  ): Promise<Carrier> {
    const carrier = await this.carriersRepository.findByIdForUpdate(
      organizationId,
      carrierId
    );

    if (!carrier) {
      throw new CarrierNotFoundException();
    }

    this.carrierPolicy.assertAssignableToDelivery(carrier);

    return carrier;
  }

  /** Idempotent status/archive change under the row lock assignment uses. */
  @Transactional()
  private async changeState(
    organizationId: string,
    id: string,
    change: CarrierState
  ): Promise<Carrier> {
    const carrier = await this.carriersRepository.findByIdForUpdate(
      organizationId,
      id
    );

    if (!carrier) {
      throw new CarrierNotFoundException();
    }

    if (isUnchanged(carrier, change)) {
      return carrier;
    }

    const updatedCarrier = await this.carriersRepository.update(
      organizationId,
      id,
      change
    );

    if (!updatedCarrier) {
      throw new CarrierNotFoundException();
    }

    return updatedCarrier;
  }
}

function isUnchanged(carrier: Carrier, change: CarrierState) {
  if (change.status !== undefined) {
    return carrier.status === change.status;
  }

  return (carrier.archivedAt === null) === (change.archivedAt === null);
}

async function withNumberConflicts<T>(write: () => Promise<T>): Promise<T> {
  try {
    return await write();
  } catch (error) {
    if (isUniqueViolation(error, "carriers_organization_mc_number_uidx")) {
      throw new CarrierNumberAlreadyExistsException("MC");
    }

    if (isUniqueViolation(error, "carriers_organization_dot_number_uidx")) {
      throw new CarrierNumberAlreadyExistsException("DOT");
    }

    throw error;
  }
}
