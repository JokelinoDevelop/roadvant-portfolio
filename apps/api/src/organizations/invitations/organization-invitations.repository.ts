import { TransactionHost } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import { and, desc, eq, sql } from "drizzle-orm";

import type { OrganizationRole } from "@/auth/organization.permissions";
import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import { invitations, organizations, users } from "@/core/database/schemas";

@Injectable()
export class OrganizationInvitationsRepository {
  constructor(
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>
  ) {}

  async findPending(invitationId: string, organizationId: string) {
    const [invitation] = await this.txHost.tx
      .select({
        createdAt: invitations.createdAt,
        email: invitations.email,
        expiresAt: invitations.expiresAt,
        id: invitations.id,
        inviterId: invitations.inviterId,
        organizationId: invitations.organizationId,
        role: sql<OrganizationRole>`${invitations.role}`,
        status: sql<"pending">`${invitations.status}`,
      })
      .from(invitations)
      .where(
        and(
          eq(invitations.id, invitationId),
          eq(invitations.organizationId, organizationId),
          eq(invitations.status, "pending")
        )
      );

    return invitation ?? null;
  }

  /**
   * A pending invitation as the signed-out invitation page shows it, found by
   * id alone: the reader has no session and so no organization.
   */
  async findPendingPublicSummary(invitationId: string) {
    const [invitation] = await this.txHost.tx
      .select({
        expiresAt: invitations.expiresAt,
        hasAccount: sql<boolean>`exists (
          select 1 from ${users}
          where lower(${users.email}) = lower(${invitations.email})
        )`,
        invitedEmail: invitations.email,
        organizationName: organizations.name,
      })
      .from(invitations)
      .innerJoin(
        organizations,
        eq(organizations.id, invitations.organizationId)
      )
      .where(
        and(eq(invitations.id, invitationId), eq(invitations.status, "pending"))
      );

    return invitation;
  }

  async listPending(organizationId: string) {
    return await this.txHost.tx
      .select({
        createdAt: invitations.createdAt,
        email: invitations.email,
        expiresAt: invitations.expiresAt,
        id: invitations.id,
        inviterId: invitations.inviterId,
        organizationId: invitations.organizationId,
        role: sql<OrganizationRole>`${invitations.role}`,
        status: sql<"pending">`${invitations.status}`,
      })
      .from(invitations)
      .where(
        and(
          eq(invitations.organizationId, organizationId),
          eq(invitations.status, "pending")
        )
      )
      .orderBy(desc(invitations.createdAt));
  }
}
