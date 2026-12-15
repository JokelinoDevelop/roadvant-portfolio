import { Transactional } from "@nestjs-cls/transactional";
import { Injectable, Logger } from "@nestjs/common";
import { roleAlwaysSeesAllCustomers } from "@roadvant/shared/teams";
import type { CustomerAccess } from "@roadvant/shared/teams";
import { ClsService } from "nestjs-cls";

import { TeamActivityRepository } from "../activity/team-activity.repository";
import { MemberAccessService } from "../member-access/member-access.service";
import type { TeamSummary } from "../team-summary.schema";
import { TeamsRepository } from "../teams.repository";
import { TeamsService } from "../teams.service";
import { InvitationGrantsRepository } from "./invitation-grants.repository";

export type InvitationGrants = {
  /** Null for owner and manager invitations, whose access is fixed. */
  customerAccess: CustomerAccess | null;
  teams: TeamSummary[];
};

/** The accepted invitation and membership Better Auth reports. */
export type AcceptedInvitation = {
  invitationId: string;
  organizationId: string;
  userId: string;
};

/**
 * Customer access and teams an invitation carries: chosen when inviting,
 * applied when the person accepts.
 */
@Injectable()
export class InvitationGrantsService {
  private readonly logger = new Logger(InvitationGrantsService.name);

  constructor(
    private readonly grants: InvitationGrantsRepository,
    private readonly teamsService: TeamsService,
    private readonly teams: TeamsRepository,
    private readonly memberAccess: MemberAccessService,
    private readonly activity: TeamActivityRepository,
    private readonly cls: ClsService
  ) {}

  /**
   * Checks the requested teams and resolves the access before the invitation
   * is created, so a bad team id creates nothing. Without a choice, access
   * defaults to Team customers when the organization uses teams and to All
   * customers when it does not.
   */
  async prepare(
    organizationId: string,
    role: string,
    requested: { customerAccess?: CustomerAccess; teamIds?: string[] }
  ): Promise<InvitationGrants> {
    const teams = await this.teamsService.requireTeams(
      organizationId,
      requested.teamIds ?? []
    );

    if (roleAlwaysSeesAllCustomers(role)) {
      return { customerAccess: null, teams };
    }

    const customerAccess =
      requested.customerAccess ??
      ((await this.teams.hasAnyTeam(organizationId)) ? "teams" : "all");

    return { customerAccess, teams };
  }

  @Transactional()
  async store(
    invitationId: string,
    organizationId: string,
    grants: InvitationGrants
  ) {
    await this.grants.store(
      invitationId,
      organizationId,
      grants.customerAccess,
      grants.teams.map((team) => team.id)
    );
  }

  /** Grants for a list of invitations, keyed by invitation id. */
  async findForInvitations(
    invitationIds: readonly string[]
  ): Promise<Map<string, InvitationGrants>> {
    const { accessRows, teamRows } =
      await this.grants.findForInvitations(invitationIds);

    return new Map(
      invitationIds.map((invitationId) => [
        invitationId,
        {
          customerAccess:
            accessRows.find((row) => row.invitationId === invitationId)
              ?.access ?? null,
          teams: teamRows
            .filter((row) => row.invitationId === invitationId)
            .map(({ id, name }) => ({ id, name })),
        },
      ])
    );
  }

  /**
   * Applies an accepted invitation's grants. Called from Better Auth's
   * after-accept hook, outside any request scope, so it opens its own CLS
   * context. Safe to repeat. A failure is logged and leaves the member with no
   * stored access and no team, which sees nothing: it fails closed.
   */
  async applyAccepted(accepted: AcceptedInvitation): Promise<void> {
    try {
      await (this.cls.isActive()
        ? this.applyInTransaction(accepted)
        : this.cls.run(() => this.applyInTransaction(accepted)));
    } catch (error) {
      // The membership is already committed; the member stays restricted.
      this.logger.error(
        `Could not apply the grants of invitation ${accepted.invitationId}`,
        error instanceof Error ? error.stack : undefined
      );
    }
  }

  @Transactional()
  private async applyInTransaction({
    invitationId,
    organizationId,
    userId,
  }: AcceptedInvitation) {
    const access = await this.grants.findAccess(invitationId);

    if (access) {
      await this.memberAccess.grantOnJoin(organizationId, userId, access);
    }

    const member = await this.teams.findMember(organizationId, userId);

    if (!member) {
      return;
    }

    for (const team of await this.grants.findTeams(invitationId)) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- one transaction connection; each membership writes its own audit event
      if (await this.teams.addMember(organizationId, team.id, userId)) {
        // oxlint-disable-next-line eslint/no-await-in-loop -- recorded with the membership it describes
        await this.activity.append(organizationId, null, {
          kind: "member_added",
          teamId: team.id,
          teamName: team.name,
          userId,
          memberName: member.name,
        });
      }
    }
  }
}
