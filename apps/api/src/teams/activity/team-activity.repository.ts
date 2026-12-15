import { TransactionHost } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import { and, desc, eq, sql } from "drizzle-orm";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import { teamActivityEvents, users } from "@/core/database/schemas";

import type { TeamActivityDetails } from "./team-activity.schema";

const eventPosition = sql`(${teamActivityEvents.occurredAt}, ${teamActivityEvents.id})`;

function positionOf(eventId: string) {
  return sql`(SELECT p.occurred_at, p.id FROM ${teamActivityEvents} p WHERE p.id = ${eventId}::uuid)`;
}

/** Writes and reads the organization's team and access audit log. */
@Injectable()
export class TeamActivityRepository {
  constructor(
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>
  ) {}

  /** Appends in the caller's transaction, so the change and its record commit together. */
  async append(
    organizationId: string,
    actorId: string | null,
    details: TeamActivityDetails
  ) {
    await this.txHost.tx
      .insert(teamActivityEvents)
      .values({ organizationId, actorId, details });
  }

  /**
   * Newest first, `limit + 1` rows so the caller can tell whether more exist.
   * With `teamId`, only the events that name that team; an access change
   * names a member and no team, so it is in the organization's log only.
   */
  listPage(
    organizationId: string,
    { teamId, beforeId }: { teamId?: string; beforeId?: string },
    limit: number
  ) {
    return this.txHost.tx
      .select({
        id: teamActivityEvents.id,
        occurredAt: teamActivityEvents.occurredAt,
        actor: { id: users.id, name: users.name },
        details: teamActivityEvents.details,
      })
      .from(teamActivityEvents)
      .leftJoin(users, eq(users.id, teamActivityEvents.actorId))
      .where(
        and(
          eq(teamActivityEvents.organizationId, organizationId),
          teamId
            ? sql`${teamActivityEvents.details}->>'teamId' = ${teamId}`
            : undefined,
          beforeId ? sql`${eventPosition} < ${positionOf(beforeId)}` : undefined
        )
      )
      .orderBy(desc(teamActivityEvents.occurredAt), desc(teamActivityEvents.id))
      .limit(limit + 1);
  }
}
