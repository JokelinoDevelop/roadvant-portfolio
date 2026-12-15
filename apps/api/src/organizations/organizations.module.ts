import { Module } from "@nestjs/common";

import { MembersModule } from "@/members/members.module";
import { TeamsModule } from "@/teams/teams.module";
import { UsersModule } from "@/users/users.module";

import { OrganizationDeletionModule } from "./deletion/organization-deletion.module";
import { OrganizationInvitationsController } from "./invitations/organization-invitations.controller";
import { OrganizationInvitationsRepository } from "./invitations/organization-invitations.repository";
import { OrganizationInvitationsService } from "./invitations/organization-invitations.service";
import { PublicInvitationsController } from "./invitations/public-invitations.controller";
import { OrganizationMembersController } from "./members/organization-members.controller";
import { OrganizationsController } from "./organizations.controller";
import { OrganizationsRepository } from "./organizations.repository";
import { OrganizationsService } from "./organizations.service";
import { OrganizationSetupController } from "./setup/organization-setup.controller";
import { OrganizationSetupRepository } from "./setup/organization-setup.repository";
import { OrganizationSetupService } from "./setup/organization-setup.service";

@Module({
  controllers: [
    OrganizationsController,
    OrganizationInvitationsController,
    PublicInvitationsController,
    OrganizationMembersController,
    OrganizationSetupController,
  ],
  imports: [
    UsersModule,
    MembersModule,
    OrganizationDeletionModule,
    TeamsModule,
  ],
  providers: [
    OrganizationsRepository,
    OrganizationsService,
    OrganizationInvitationsRepository,
    OrganizationInvitationsService,
    OrganizationSetupRepository,
    OrganizationSetupService,
  ],
})
export class OrganizationsModule {}
