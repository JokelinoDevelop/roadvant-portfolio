import { Transactional } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";

import { isUniqueViolation } from "@/common/database/errors";
import { CustomerNotFoundException } from "@/customers/customer.exceptions";

import { TeamActivityRepository } from "./activity/team-activity.repository";
import type { CustomerScope } from "./customer-scope/customer-scope";
import { encodeTeamActivityCursor } from "./dto/team-activity.dto";
import type { TeamActivityQuery } from "./dto/team-activity.dto";
import { NewCustomerTeamsPolicy } from "./policies/new-customer-teams.policy";
import type { TeamSummary } from "./team-summary.schema";
import {
  TeamMemberNotFoundException,
  TeamNameAlreadyExistsException,
  TeamNotFoundException,
} from "./team.exceptions";
import { TeamsRepository } from "./teams.repository";

/** Team records, membership and customer assignment, each change audited. */
@Injectable()
export class TeamsService {
  constructor(
    private readonly teams: TeamsRepository,
    private readonly activity: TeamActivityRepository,
    private readonly newCustomerTeams: NewCustomerTeamsPolicy
  ) {}

  async list(organizationId: string, scope: CustomerScope) {
    const data = await this.teams.listWithCounts(organizationId, scope);

    return { data };
  }

  @Transactional()
  async create(organizationId: string, actorId: string, name: string) {
    const team = await withNameConflict(() =>
      this.teams.insert(organizationId, actorId, name)
    );

    await this.activity.append(organizationId, actorId, {
      kind: "team_created",
      teamId: team.id,
      teamName: team.name,
    });

    return team;
  }

  async get(organizationId: string, teamId: string) {
    const team = await this.teams.findById(organizationId, teamId);

    if (!team) {
      throw new TeamNotFoundException();
    }

    const members = await this.teams.findMembers(organizationId, teamId);

    return {
      ...team,
      members: members.map(({ seesAllCustomers, ...member }) => ({
        ...member,
        customerAccess: seesAllCustomers
          ? ("all" as const)
          : ("teams" as const),
      })),
    };
  }

  /** The team's customers as the viewer sees them; a missing team is a 404. */
  async listCustomers(
    organizationId: string,
    teamId: string,
    scope: CustomerScope
  ) {
    await this.requireTeam(organizationId, teamId);

    const data = await this.teams.findCustomers(organizationId, teamId, scope);

    return { data };
  }

  @Transactional()
  async rename(
    organizationId: string,
    actorId: string,
    teamId: string,
    name: string
  ) {
    const before = await this.requireTeam(organizationId, teamId);

    const team = await withNameConflict(() =>
      this.teams.rename(organizationId, teamId, name)
    );

    if (!team) {
      throw new TeamNotFoundException();
    }

    if (before.name !== team.name) {
      await this.activity.append(organizationId, actorId, {
        kind: "team_renamed",
        teamId,
        teamName: team.name,
        previousName: before.name,
      });
    }

    return team;
  }

  /** Deletes the team with its memberships and customer assignments. */
  @Transactional()
  async delete(organizationId: string, actorId: string, teamId: string) {
    const team = await this.teams.delete(organizationId, teamId);

    if (!team) {
      throw new TeamNotFoundException();
    }

    await this.activity.append(organizationId, actorId, {
      kind: "team_deleted",
      teamId,
      teamName: team.name,
    });
  }

  @Transactional()
  async addMember(
    organizationId: string,
    actorId: string,
    teamId: string,
    userId: string
  ) {
    const team = await this.requireTeam(organizationId, teamId);

    const member = await this.teams.findMember(organizationId, userId);

    if (!member) {
      throw new TeamMemberNotFoundException();
    }

    if (await this.teams.addMember(organizationId, teamId, userId)) {
      await this.activity.append(organizationId, actorId, {
        kind: "member_added",
        teamId,
        teamName: team.name,
        userId,
        memberName: member.name,
      });
    }
  }

  @Transactional()
  async removeMember(
    organizationId: string,
    actorId: string,
    teamId: string,
    userId: string
  ) {
    const team = await this.requireTeam(organizationId, teamId);

    const member = await this.teams.findMember(organizationId, userId);

    if (!member) {
      throw new TeamMemberNotFoundException();
    }

    if (await this.teams.removeMember(organizationId, teamId, userId)) {
      await this.activity.append(organizationId, actorId, {
        kind: "member_removed",
        teamId,
        teamName: team.name,
        userId,
        memberName: member.name,
      });
    }
  }

  @Transactional()
  async addCustomer(
    organizationId: string,
    actorId: string,
    teamId: string,
    customerId: string
  ) {
    const team = await this.requireTeam(organizationId, teamId);

    const customer = await this.requireCustomer(organizationId, customerId);

    await this.assign(organizationId, actorId, team, customer);
  }

  @Transactional()
  async removeCustomer(
    organizationId: string,
    actorId: string,
    teamId: string,
    customerId: string
  ) {
    const team = await this.requireTeam(organizationId, teamId);

    const customer = await this.requireCustomer(organizationId, customerId);

    await this.unassign(organizationId, actorId, team, customer);
  }

  /**
   * Replaces a customer's teams with `teamIds`, recording each assignment and
   * removal. A team of another organization is a 404.
   */
  @Transactional()
  async setCustomerTeams(
    organizationId: string,
    actorId: string,
    customerId: string,
    teamIds: readonly string[]
  ): Promise<TeamSummary[]> {
    const customer = await this.requireCustomer(organizationId, customerId);

    const wanted = await this.requireTeams(organizationId, teamIds);

    const current = await this.teams.findCustomerTeams(
      organizationId,
      customerId
    );

    const wantedIds = new Set(wanted.map((team) => team.id));

    const currentIds = new Set(current.map((team) => team.id));

    for (const team of current.filter(({ id }) => !wantedIds.has(id))) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- one transaction connection; each change writes its own audit event
      await this.unassign(organizationId, actorId, team, customer);
    }

    for (const team of wanted.filter(({ id }) => !currentIds.has(id))) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- one transaction connection; each change writes its own audit event
      await this.assign(organizationId, actorId, team, customer);
    }

    return this.teams.findCustomerTeams(organizationId, customerId);
  }

  /**
   * Puts a newly created customer on the teams the policy chooses for its
   * creator, and returns them. Call inside the customer's create transaction,
   * so a refusal also rolls the customer back.
   */
  async placeNewCustomer(input: {
    organizationId: string;
    actorId: string;
    scope: CustomerScope;
    canManageTeams: boolean;
    customer: { id: string; name: string };
    requestedTeamIds: readonly string[] | undefined;
  }): Promise<TeamSummary[]> {
    const { organizationId, actorId, customer } = input;

    const actorTeams = await this.teams.findUserTeams(organizationId, actorId);

    const teamIds = this.newCustomerTeams.decide({
      scope: input.scope,
      actorTeamIds: actorTeams.map((team) => team.id),
      requestedTeamIds: input.requestedTeamIds,
      canManageTeams: input.canManageTeams,
    });

    for (const team of await this.requireTeams(organizationId, teamIds)) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- one transaction connection; each change writes its own audit event
      await this.assign(organizationId, actorId, team, customer);
    }

    return this.teams.findCustomerTeams(organizationId, customer.id);
  }

  /** The teams a customer is on. */
  findCustomerTeams(organizationId: string, customerId: string) {
    return this.teams.findCustomerTeams(organizationId, customerId);
  }

  /** The teams a member is on. */
  findUserTeams(organizationId: string, userId: string) {
    return this.teams.findUserTeams(organizationId, userId);
  }

  /** Teams of the organization among `teamIds`; any other id is a 404. */
  async requireTeams(organizationId: string, teamIds: readonly string[]) {
    const uniqueIds = [...new Set(teamIds)];

    const found = await this.teams.findByIds(organizationId, uniqueIds);

    if (found.length !== uniqueIds.length) {
      throw new TeamNotFoundException();
    }

    return found;
  }

  /** The viewer's own access and teams, for the web to explain what they see. */
  async getAccess(
    organizationId: string,
    userId: string,
    scope: CustomerScope
  ) {
    const teams = await this.teams.findUserTeams(organizationId, userId);

    const restricted = scope.kind === "teams";

    return {
      access: restricted ? ("teams" as const) : ("all" as const),
      restricted,
      teams,
    };
  }

  async listActivity(organizationId: string, query: TeamActivityQuery) {
    const rows = await this.activity.listPage(
      organizationId,
      { teamId: query.teamId, beforeId: query.cursor?.id },
      query.limit
    );

    const page = rows.slice(0, query.limit);

    const last = page.at(-1);

    return {
      data: page,
      nextCursor:
        rows.length > query.limit && last
          ? encodeTeamActivityCursor({ id: last.id })
          : null,
    };
  }

  private async requireTeam(organizationId: string, teamId: string) {
    const team = await this.teams.findById(organizationId, teamId);

    if (!team) {
      throw new TeamNotFoundException();
    }

    return team;
  }

  private async requireCustomer(organizationId: string, customerId: string) {
    const customer = await this.teams.findCustomer(organizationId, customerId);

    if (!customer) {
      throw new CustomerNotFoundException();
    }

    return customer;
  }

  private async assign(
    organizationId: string,
    actorId: string,
    team: TeamSummary,
    customer: { id: string; name: string }
  ) {
    if (await this.teams.addCustomer(organizationId, team.id, customer.id)) {
      await this.activity.append(organizationId, actorId, {
        kind: "customer_assigned",
        teamId: team.id,
        teamName: team.name,
        customerId: customer.id,
        customerName: customer.name,
      });
    }
  }

  private async unassign(
    organizationId: string,
    actorId: string,
    team: TeamSummary,
    customer: { id: string; name: string }
  ) {
    if (await this.teams.removeCustomer(organizationId, team.id, customer.id)) {
      await this.activity.append(organizationId, actorId, {
        kind: "customer_unassigned",
        teamId: team.id,
        teamName: team.name,
        customerId: customer.id,
        customerName: customer.name,
      });
    }
  }
}

async function withNameConflict<T>(write: () => Promise<T>): Promise<T> {
  try {
    return await write();
  } catch (error) {
    if (isUniqueViolation(error, "teams_organization_name_uidx")) {
      throw new TeamNameAlreadyExistsException();
    }

    throw error;
  }
}
