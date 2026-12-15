import { sql } from "drizzle-orm";
import type { AnyColumn, SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";

import { teamCustomers, teamMembers, teams } from "@/core/database/schemas";

import type { TeamSummary } from "./team-summary.schema";

const summaryTeams = alias(teams, "summary_teams");

const summaryTeamCustomers = alias(teamCustomers, "summary_team_customers");

const summaryTeamMembers = alias(teamMembers, "summary_team_members");

/**
 * Read fragments other slices select beside their own rows, so a list of
 * customers or members names its teams in one query instead of one per row.
 */

function teamsJson(fromAndWhere: SQL): SQL<TeamSummary[]> {
  return sql<TeamSummary[]>`coalesce((
    SELECT json_agg(
      json_build_object('id', ${summaryTeams.id}, 'name', ${summaryTeams.name})
      ORDER BY lower(${summaryTeams.name}), ${summaryTeams.id}
    )
    ${fromAndWhere}
  ), '[]'::json)`;
}

/** The teams a customer is on, as `[{ id, name }]` by name. */
export function customerTeamsJson(
  organizationId: AnyColumn,
  customerId: AnyColumn
): SQL<TeamSummary[]> {
  return teamsJson(sql`
    FROM ${teamCustomers} AS ${summaryTeamCustomers}
    INNER JOIN ${teams} AS ${summaryTeams}
      ON ${summaryTeams.organizationId} = ${summaryTeamCustomers.organizationId}
     AND ${summaryTeams.id} = ${summaryTeamCustomers.teamId}
    WHERE ${summaryTeamCustomers.organizationId} = ${organizationId}
      AND ${summaryTeamCustomers.customerId} = ${customerId}`);
}

/** The teams a member is on, as `[{ id, name }]` by name. */
export function memberTeamsJson(
  organizationId: AnyColumn,
  userId: AnyColumn
): SQL<TeamSummary[]> {
  return teamsJson(sql`
    FROM ${teamMembers} AS ${summaryTeamMembers}
    INNER JOIN ${teams} AS ${summaryTeams}
      ON ${summaryTeams.organizationId} = ${summaryTeamMembers.organizationId}
     AND ${summaryTeams.id} = ${summaryTeamMembers.teamId}
    WHERE ${summaryTeamMembers.organizationId} = ${organizationId}
      AND ${summaryTeamMembers.userId} = ${userId}`);
}

/** True when the customer is on no team. */
export function customerHasNoTeam(
  organizationId: AnyColumn,
  customerId: AnyColumn
): SQL {
  return sql`NOT EXISTS (
    SELECT 1 FROM ${teamCustomers} AS ${summaryTeamCustomers}
    WHERE ${summaryTeamCustomers.organizationId} = ${organizationId}
      AND ${summaryTeamCustomers.customerId} = ${customerId}
  )`;
}

/** True when the customer is on the given team. */
export function customerOnTeam(
  organizationId: AnyColumn,
  customerId: AnyColumn,
  teamId: string
): SQL {
  return sql`EXISTS (
    SELECT 1 FROM ${teamCustomers} AS ${summaryTeamCustomers}
    WHERE ${summaryTeamCustomers.organizationId} = ${organizationId}
      AND ${summaryTeamCustomers.customerId} = ${customerId}
      AND ${summaryTeamCustomers.teamId} = ${teamId}
  )`;
}
