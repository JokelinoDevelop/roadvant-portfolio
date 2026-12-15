import { Transactional } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import { roleAlwaysSeesAllCustomers } from "@roadvant/shared/teams";
import type { CustomerAccess } from "@roadvant/shared/teams";

import { TeamActivityRepository } from "../activity/team-activity.repository";
import {
  CustomerAccessFixedForRoleException,
  TeamMemberNotFoundException,
} from "../team.exceptions";
import { TeamsRepository } from "../teams.repository";
import { MemberAccessRepository } from "./member-access.repository";

/** Changes which customers a member sees. */
@Injectable()
export class MemberAccessService {
  constructor(
    private readonly access: MemberAccessRepository,
    private readonly teams: TeamsRepository,
    private readonly activity: TeamActivityRepository
  ) {}

  /**
   * Sets a member's access and records the change. Setting the value already
   * stored writes nothing. Owners and managers always see every customer, so
   * their access cannot be set.
   */
  @Transactional()
  async set(
    organizationId: string,
    actorId: string,
    userId: string,
    access: CustomerAccess
  ) {
    const member = await this.teams.findMember(organizationId, userId);

    if (!member) {
      throw new TeamMemberNotFoundException();
    }

    if (roleAlwaysSeesAllCustomers(member.role)) {
      throw new CustomerAccessFixedForRoleException();
    }

    const stored = await this.access.findForUpdate(organizationId, userId);

    const previous = stored ?? "teams";

    if (stored !== access) {
      await this.access.upsert(organizationId, userId, access, actorId);
    }

    if (previous !== access) {
      await this.activity.append(organizationId, actorId, {
        kind: "member_access_changed",
        userId,
        memberName: member.name,
        from: previous,
        to: access,
      });
    }

    return { userId, access };
  }

  /**
   * Stores the access an accepted invitation grants, without an actor. Used
   * when a membership is created, so it overwrites nothing a manager chose.
   */
  @Transactional()
  async grantOnJoin(
    organizationId: string,
    userId: string,
    access: CustomerAccess
  ) {
    const member = await this.teams.findMember(organizationId, userId);

    if (!member || roleAlwaysSeesAllCustomers(member.role)) {
      return;
    }

    await this.access.upsert(organizationId, userId, access, null);
  }
}
