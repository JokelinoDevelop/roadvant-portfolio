import { TransactionHost } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import type { CustomerAccess } from "@roadvant/shared/teams";
import { asc, eq, inArray, sql } from "drizzle-orm";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import {
  invitationCustomerAccess,
  invitationTeams,
  teams,
} from "@/core/database/schemas";

/** What an invitation grants on acceptance: customer access and teams. */
@Injectable()
export class InvitationGrantsRepository {
  constructor(
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>
  ) {}

  /** Replaces the invitation's grants. Teams must belong to `organizationId`. */
  async store(
    invitationId: string,
    organizationId: string,
    access: CustomerAccess | null,
    teamIds: readonly string[]
  ) {
    const { tx } = this.txHost;

    await tx
      .delete(invitationCustomerAccess)
      .where(eq(invitationCustomerAccess.invitationId, invitationId));

    await tx
      .delete(invitationTeams)
      .where(eq(invitationTeams.invitationId, invitationId));

    if (access) {
      await tx
        .insert(invitationCustomerAccess)
        .values({ invitationId, access });
    }

    if (teamIds.length > 0) {
      await tx
        .insert(invitationTeams)
        .values(
          teamIds.map((teamId) => ({ invitationId, organizationId, teamId }))
        );
    }
  }

  async findAccess(invitationId: string) {
    const [row] = await this.txHost.tx
      .select({ access: invitationCustomerAccess.access })
      .from(invitationCustomerAccess)
      .where(eq(invitationCustomerAccess.invitationId, invitationId))
      .limit(1);

    return row?.access;
  }

  /** The invitation's teams that still exist, by name. */
  findTeams(invitationId: string) {
    return this.txHost.tx
      .select({ id: teams.id, name: teams.name })
      .from(invitationTeams)
      .innerJoin(teams, eq(teams.id, invitationTeams.teamId))
      .where(eq(invitationTeams.invitationId, invitationId))
      .orderBy(asc(sql`lower(${teams.name})`));
  }

  /** Grants of many invitations at once, for the pending list. */
  async findForInvitations(invitationIds: readonly string[]) {
    if (invitationIds.length === 0) {
      return { accessRows: [], teamRows: [] };
    }

    const ids = [...invitationIds];

    const [accessRows, teamRows] = await Promise.all([
      this.txHost.tx
        .select({
          invitationId: invitationCustomerAccess.invitationId,
          access: invitationCustomerAccess.access,
        })
        .from(invitationCustomerAccess)
        .where(inArray(invitationCustomerAccess.invitationId, ids)),
      this.txHost.tx
        .select({
          invitationId: invitationTeams.invitationId,
          id: teams.id,
          name: teams.name,
        })
        .from(invitationTeams)
        .innerJoin(teams, eq(teams.id, invitationTeams.teamId))
        .where(inArray(invitationTeams.invitationId, ids))
        .orderBy(asc(sql`lower(${teams.name})`)),
    ]);

    return { accessRows, teamRows };
  }
}
