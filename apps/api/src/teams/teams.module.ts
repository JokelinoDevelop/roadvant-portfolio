import { Module } from "@nestjs/common";

import { TeamActivityRepository } from "./activity/team-activity.repository";
import { InvitationGrantsRepository } from "./invitation-grants/invitation-grants.repository";
import { InvitationGrantsService } from "./invitation-grants/invitation-grants.service";
import { MemberAccessController } from "./member-access/member-access.controller";
import { MemberAccessRepository } from "./member-access/member-access.repository";
import { MemberAccessService } from "./member-access/member-access.service";
import { NewCustomerTeamsPolicy } from "./policies/new-customer-teams.policy";
import { TeamsController } from "./teams.controller";
import { TeamsRepository } from "./teams.repository";
import { TeamsService } from "./teams.service";

/**
 * Teams, their members and customers, and members' customer access. The
 * customer scope itself lives in the global `CustomerScopeModule`.
 */
@Module({
  controllers: [TeamsController, MemberAccessController],
  providers: [
    TeamsService,
    TeamsRepository,
    TeamActivityRepository,
    MemberAccessService,
    MemberAccessRepository,
    NewCustomerTeamsPolicy,
    InvitationGrantsService,
    InvitationGrantsRepository,
  ],
  exports: [TeamsService, MemberAccessService, InvitationGrantsService],
})
export class TeamsModule {}
