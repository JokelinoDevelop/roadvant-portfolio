import { Transactional } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";

import { percentage } from "@/analytics/analytics.helpers";
import { buildPaginatedResponse } from "@/common/schemas/pagination.schema";
import type { Customer } from "@/core/database/schemas";
import type { CustomerScope } from "@/teams/customer-scope/customer-scope";
import type { TeamSummary } from "@/teams/team-summary.schema";
import { TeamsService } from "@/teams/teams.service";

import { CustomerNotFoundException } from "./customer.exceptions";
import { CustomersRepository } from "./customers.repository";
import type { CustomerListQuery } from "./dto/customer-list.dto";
import type {
  CreateCustomerInput,
  UpdateCustomerInput,
} from "./dto/customer-write.dto";
import { CustomerPolicy } from "./policies/customer.policy";

/** Who is creating a customer, which decides the teams it joins. */
export type CustomerCreator = {
  actorId: string;
  scope: CustomerScope;
  /** Whether the creator holds `team:update`. */
  canManageTeams: boolean;
};

type CustomerWithTeams = Customer & { teams: TeamSummary[] };

@Injectable()
export class CustomersService {
  constructor(
    private readonly customersRepository: CustomersRepository,
    private readonly customerPolicy: CustomerPolicy,
    private readonly teams: TeamsService
  ) {}

  /**
   * Creates the customer and puts it on the teams its creator may and must
   * use, in one transaction: a refused team choice creates nothing.
   */
  @Transactional()
  async create(
    organizationId: string,
    creator: CustomerCreator,
    input: CreateCustomerInput
  ): Promise<CustomerWithTeams> {
    const { teamIds, ...fields } = input;

    const customer = await this.customersRepository.create(
      organizationId,
      creator.actorId,
      fields
    );

    const teams = await this.teams.placeNewCustomer({
      organizationId,
      actorId: creator.actorId,
      scope: creator.scope,
      canManageTeams: creator.canManageTeams,
      customer,
      requestedTeamIds: teamIds,
    });

    return { ...customer, teams };
  }

  async list(
    organizationId: string,
    scope: CustomerScope,
    query: CustomerListQuery
  ) {
    const { data, total } = await this.customersRepository.list(
      organizationId,
      scope,
      query
    );

    const listedCustomers = data.map(
      ({ onTimeStops, lateStops, ...customer }) => ({
        ...customer,
        onTimePercent: percentage(onTimeStops, onTimeStops + lateStops),
      })
    );

    return buildPaginatedResponse(listedCustomers, { ...query, total });
  }

  async get(organizationId: string, id: string): Promise<Customer> {
    const customer = await this.customersRepository.findById(
      organizationId,
      id
    );

    if (!customer) {
      throw new CustomerNotFoundException();
    }

    return customer;
  }

  /** {@link get} with the customer's teams, for responses. */
  async read(organizationId: string, id: string): Promise<CustomerWithTeams> {
    return this.withTeams(await this.get(organizationId, id));
  }

  @Transactional()
  async update(
    organizationId: string,
    id: string,
    input: UpdateCustomerInput
  ): Promise<CustomerWithTeams> {
    const updatedCustomer = await this.customersRepository.update(
      organizationId,
      id,
      input
    );

    if (!updatedCustomer) {
      throw new CustomerNotFoundException();
    }

    return this.withTeams(updatedCustomer);
  }

  @Transactional()
  async archive(
    organizationId: string,
    id: string
  ): Promise<CustomerWithTeams> {
    const customer = await this.customersRepository.findByIdForUpdate(
      organizationId,
      id
    );

    if (!customer) {
      throw new CustomerNotFoundException();
    }

    if (customer.archivedAt) {
      return this.withTeams(customer);
    }

    const archivedCustomer = await this.customersRepository.update(
      organizationId,
      id,
      {
        archivedAt: new Date(),
      }
    );

    if (!archivedCustomer) {
      throw new CustomerNotFoundException();
    }

    return this.withTeams(archivedCustomer);
  }

  @Transactional()
  async unarchive(
    organizationId: string,
    id: string
  ): Promise<CustomerWithTeams> {
    const customer = await this.customersRepository.findByIdForUpdate(
      organizationId,
      id
    );

    if (!customer) {
      throw new CustomerNotFoundException();
    }

    if (!customer.archivedAt) {
      return this.withTeams(customer);
    }

    const unarchivedCustomer = await this.customersRepository.update(
      organizationId,
      id,
      {
        archivedAt: null,
      }
    );

    if (!unarchivedCustomer) {
      throw new CustomerNotFoundException();
    }

    return this.withTeams(unarchivedCustomer);
  }

  /** Replaces the customer's teams. Owners and managers only, by permission. */
  async setTeams(
    organizationId: string,
    actorId: string,
    customerId: string,
    teamIds: readonly string[]
  ) {
    const teams = await this.teams.setCustomerTeams(
      organizationId,
      actorId,
      customerId,
      teamIds
    );

    return { teams };
  }

  /**
   * Locks the organization-owned customer and rejects archived customers.
   * Call inside the delivery write transaction so the lock remains held through
   * assignment; archive takes the same lock to prevent assignments racing it.
   * A customer outside the actor's scope is a 404, so a delivery can only be
   * booked for, or moved to, a customer the actor sees.
   */
  async lockCustomerAndValidateForDelivery(
    organizationId: string,
    customerId: string,
    scope: CustomerScope
  ): Promise<void> {
    const customer = await this.customersRepository.findByIdForUpdate(
      organizationId,
      customerId,
      scope
    );

    if (!customer) {
      throw new CustomerNotFoundException();
    }

    this.customerPolicy.assertAssignableToDelivery(customer);
  }

  private async withTeams(customer: Customer): Promise<CustomerWithTeams> {
    const teams = await this.teams.findCustomerTeams(
      customer.organizationId,
      customer.id
    );

    return { ...customer, teams };
  }
}
