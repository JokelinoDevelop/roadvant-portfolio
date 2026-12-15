import { Injectable } from "@nestjs/common";

import type { CustomerScope } from "../customer-scope/customer-scope";
import {
  CustomerTeamChoiceRequiredException,
  CustomerTeamNotAllowedException,
  CustomerTeamRequiredException,
} from "../team.exceptions";

export type NewCustomerTeamsInput = {
  /** The creator's scope: `teams` must keep the new customer visible to them. */
  scope: CustomerScope;
  /** The teams the creator is on. */
  actorTeamIds: readonly string[];
  /** `teamIds` from the request; undefined when not sent. */
  requestedTeamIds: readonly string[] | undefined;
  /** Whether the creator holds `team:update` (owners and managers). */
  canManageTeams: boolean;
};

/**
 * Which teams a newly created customer joins.
 *
 * A Team customers creator must keep the customer visible to themself, so it
 * joins at least one of their own teams: their only team automatically, or
 * the ones they choose when they are on several. One on no team cannot create
 * a customer. Anyone else may name teams or none. Naming a team the creator is
 * not on needs `team:update`.
 */
@Injectable()
export class NewCustomerTeamsPolicy {
  decide({
    scope,
    actorTeamIds,
    requestedTeamIds,
    canManageTeams,
  }: NewCustomerTeamsInput): string[] {
    const requested = [...new Set(requestedTeamIds)];

    if (scope.kind === "teams") {
      return decideForTeamCustomersCreator(actorTeamIds, requested);
    }

    const onOtherTeams = requested.some((id) => !actorTeamIds.includes(id));

    if (onOtherTeams && !canManageTeams) {
      throw new CustomerTeamNotAllowedException();
    }

    return requested;
  }
}

function decideForTeamCustomersCreator(
  actorTeamIds: readonly string[],
  requested: string[]
): string[] {
  const [onlyTeamId, ...otherTeamIds] = actorTeamIds;

  if (onlyTeamId === undefined) {
    throw new CustomerTeamRequiredException();
  }

  if (requested.length === 0) {
    if (otherTeamIds.length > 0) {
      throw new CustomerTeamChoiceRequiredException();
    }

    return [onlyTeamId];
  }

  if (requested.some((id) => !actorTeamIds.includes(id))) {
    throw new CustomerTeamNotAllowedException();
  }

  return requested;
}
