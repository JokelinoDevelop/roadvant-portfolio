import {
  ORGANIZATION_ROLES,
  organizationRoleDetails,
} from "@roadvant/shared/organization-permissions";
import { z } from "zod";

import type { TeamMemberRole } from "../team.types";

export const teamMemberRoles = [
  ...ORGANIZATION_ROLES,
] satisfies TeamMemberRole[];

export const teamMemberRoleSchema = z.enum(teamMemberRoles);

export const teamMemberRoleLabels: Record<TeamMemberRole, string> = {
  owner: organizationRoleDetails.owner.label,
  manager: organizationRoleDetails.manager.label,
  broker: organizationRoleDetails.broker.label,
  dispatcher: organizationRoleDetails.dispatcher.label,
  accounting: organizationRoleDetails.accounting.label,
};

export const teamMemberRoleItems = teamMemberRoles.map((role) => ({
  label: teamMemberRoleLabels[role],
  value: role,
}));

/**
 * The roles an actor may give someone. Only an owner grants or changes the
 * owner role; the API refuses it for anyone else.
 */
export function assignableRoles(actorRole: TeamMemberRole): TeamMemberRole[] {
  return actorRole === "owner"
    ? teamMemberRoles
    : teamMemberRoles.filter((role) => role !== "owner");
}
