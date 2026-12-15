import type {
  TeamCustomersResponseDtoOutput,
  TeamDetailResponseDtoOutput,
} from "@roadvant/api-client";
import { roleAlwaysSeesAllCustomers } from "@roadvant/shared/teams";

export type TeamDetail = TeamDetailResponseDtoOutput;

export type TeamDetailMember = TeamDetail["members"][number];

/** A customer on the team, with its open loads and every team it is on. */
export type TeamCustomer = TeamCustomersResponseDtoOutput["data"][number];

/**
 * Whether teams decide what this member sees. Owners and managers see every
 * customer whatever their stored access, so a team only groups them.
 */
export function isLimitedToTeams(member: TeamDetailMember) {
  return (
    member.customerAccess === "teams" &&
    !roleAlwaysSeesAllCustomers(member.role)
  );
}
