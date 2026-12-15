import { Injectable, NotFoundException } from "@nestjs/common";
import { AuthService } from "@thallesp/nestjs-better-auth";

import { Auth } from "@/auth/auth.config";
import { InvitationGrantsService } from "@/teams/invitation-grants/invitation-grants.service";

import type { IActionableOrganizationInvitationInput } from "../dto/actionable-organization-invitation.dto";
import type {
  ICreateOrganizationInvitationBody,
  ICreateOrganizationInvitationResponseInput,
} from "../dto/create-organization-invitation.dto";
import type { IPublicInvitationResponseInput } from "../dto/public-invitation.dto";
import { InvitationNotFoundException } from "../organizations.exceptions";
import { OrganizationInvitationsRepository } from "./organization-invitations.repository";

@Injectable()
export class OrganizationInvitationsService {
  constructor(
    private readonly authService: AuthService<Auth>,
    private readonly invitationsRepo: OrganizationInvitationsRepository,
    private readonly grants: InvitationGrantsService
  ) {}

  /**
   * Invites with the customer access and teams applied on acceptance. Teams
   * are checked first, so a bad team id creates no invitation. Resending an
   * invitation keeps its id, so it keeps its grants.
   */
  async create(
    body: ICreateOrganizationInvitationBody,
    organizationId: string,
    headers: Headers
  ): Promise<ICreateOrganizationInvitationResponseInput> {
    const grants = await this.grants.prepare(organizationId, body.role, body);

    const invitation = await this.authService.api.createInvitation({
      body: { email: body.email, organizationId, role: body.role },
      headers,
    });

    await this.grants.store(invitation.id, organizationId, grants);

    return await this.findPending(invitation.id, organizationId);
  }

  async list(
    organizationId: string
  ): Promise<IActionableOrganizationInvitationInput[]> {
    const pending = await this.invitationsRepo.listPending(organizationId);

    const grants = await this.grants.findForInvitations(
      pending.map((invitation) => invitation.id)
    );

    return pending.map((invitation) => ({
      ...invitation,
      customerAccess: grants.get(invitation.id)?.customerAccess ?? null,
      teams: grants.get(invitation.id)?.teams ?? [],
    }));
  }

  async resend(
    invitationId: string,
    organizationId: string,
    headers: Headers
  ): Promise<ICreateOrganizationInvitationResponseInput> {
    const invitation = await this.findPending(invitationId, organizationId);

    const resentInvitation = await this.authService.api.createInvitation({
      body: {
        email: invitation.email,
        organizationId,
        resend: true,
        role: invitation.role,
      },
      headers,
    });

    return await this.findPending(resentInvitation.id, organizationId);
  }

  async cancel(invitationId: string, organizationId: string, headers: Headers) {
    await this.findPending(invitationId, organizationId);

    await this.authService.api.cancelInvitation({
      body: { invitationId },
      headers,
    });
  }

  /**
   * What the invitation page shows someone who has not signed in yet: the
   * company, the invited address, and whether that address has an account.
   * The id is the only credential, as it is in the emailed link. An expired
   * invitation is treated as missing.
   */
  async findPublicSummary(
    invitationId: string
  ): Promise<IPublicInvitationResponseInput> {
    const invitation =
      await this.invitationsRepo.findPendingPublicSummary(invitationId);

    if (!invitation || invitation.expiresAt <= new Date()) {
      throw new InvitationNotFoundException();
    }

    return {
      hasAccount: invitation.hasAccount,
      invitedEmail: invitation.invitedEmail,
      organizationName: invitation.organizationName,
    };
  }

  private async findPending(invitationId: string, organizationId: string) {
    const invitation = await this.invitationsRepo.findPending(
      invitationId,
      organizationId
    );

    if (!invitation) {
      throw new NotFoundException("Invitation not found");
    }

    const grants = await this.grants.findForInvitations([invitationId]);

    return {
      ...invitation,
      customerAccess: grants.get(invitationId)?.customerAccess ?? null,
      teams: grants.get(invitationId)?.teams ?? [],
    };
  }
}
