import { describe, expect, it } from "vitest";

import type { CustomerScope } from "../customer-scope/customer-scope";
import {
  CustomerTeamChoiceRequiredException,
  CustomerTeamNotAllowedException,
  CustomerTeamRequiredException,
} from "../team.exceptions";
import { NewCustomerTeamsPolicy } from "./new-customer-teams.policy";

const NORTH = "00000000-0000-4000-8000-000000000001";
const SOUTH = "00000000-0000-4000-8000-000000000002";

const restricted: CustomerScope = {
  kind: "teams",
  organizationId: "00000000-0000-4000-8000-0000000000aa",
  userId: "00000000-0000-4000-8000-0000000000bb",
};

const unrestricted: CustomerScope = { kind: "all" };

const policy = new NewCustomerTeamsPolicy();

describe("new customer teams", () => {
  it("refuses a Team customers creator on no team, since they could never see the customer", () => {
    expect(() =>
      policy.decide({
        scope: restricted,
        actorTeamIds: [],
        requestedTeamIds: undefined,
        canManageTeams: false,
      })
    ).toThrow(CustomerTeamRequiredException);
  });

  it("puts a Team customers creator's customer on their only team when none is named", () => {
    expect(
      policy.decide({
        scope: restricted,
        actorTeamIds: [NORTH],
        requestedTeamIds: undefined,
        canManageTeams: false,
      })
    ).toStrictEqual([NORTH]);
  });

  it("asks a Team customers creator on several teams to choose", () => {
    expect(() =>
      policy.decide({
        scope: restricted,
        actorTeamIds: [NORTH, SOUTH],
        requestedTeamIds: [],
        canManageTeams: false,
      })
    ).toThrow(CustomerTeamChoiceRequiredException);
  });

  it("keeps the teams a Team customers creator chose among their own", () => {
    expect(
      policy.decide({
        scope: restricted,
        actorTeamIds: [NORTH, SOUTH],
        requestedTeamIds: [SOUTH, SOUTH],
        canManageTeams: false,
      })
    ).toStrictEqual([SOUTH]);
  });

  it("refuses a Team customers creator naming a team they are not on", () => {
    expect(() =>
      policy.decide({
        scope: restricted,
        actorTeamIds: [NORTH],
        requestedTeamIds: [NORTH, SOUTH],
        canManageTeams: false,
      })
    ).toThrow(CustomerTeamNotAllowedException);
  });

  it("lets an All customers creator create a customer on no team", () => {
    expect(
      policy.decide({
        scope: unrestricted,
        actorTeamIds: [],
        requestedTeamIds: undefined,
        canManageTeams: false,
      })
    ).toStrictEqual([]);
  });

  it("lets an All customers creator add the customer to their own team", () => {
    expect(
      policy.decide({
        scope: unrestricted,
        actorTeamIds: [NORTH],
        requestedTeamIds: [NORTH],
        canManageTeams: false,
      })
    ).toStrictEqual([NORTH]);
  });

  it("refuses an All customers creator without team:update naming another team", () => {
    expect(() =>
      policy.decide({
        scope: unrestricted,
        actorTeamIds: [NORTH],
        requestedTeamIds: [SOUTH],
        canManageTeams: false,
      })
    ).toThrow(CustomerTeamNotAllowedException);
  });

  it("lets a manager put the customer on any team", () => {
    expect(
      policy.decide({
        scope: unrestricted,
        actorTeamIds: [],
        requestedTeamIds: [NORTH, SOUTH],
        canManageTeams: true,
      })
    ).toStrictEqual([NORTH, SOUTH]);
  });
});
