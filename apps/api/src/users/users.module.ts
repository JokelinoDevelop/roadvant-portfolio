import { Module } from "@nestjs/common";

import { UsersPolicy } from "./policies/users.policy";
import { ProfilePictureFilesController } from "./profile-picture/profile-picture-files.controller";
import { ProfilePictureController } from "./profile-picture/profile-picture.controller";
import { ProfilePictureRepository } from "./profile-picture/profile-picture.repository";
import { ProfilePictureService } from "./profile-picture/profile-picture.service";
import { UsersOrganizationsRepository } from "./users-organizations.repository";
import { UsersOrganizationsService } from "./users-organizations.service";
import { UsersController } from "./users.controller";
import { UsersRepository } from "./users.repository";
import { UsersService } from "./users.service";

@Module({
  controllers: [
    UsersController,
    ProfilePictureController,
    ProfilePictureFilesController,
  ],
  exports: [UsersService],
  providers: [
    ProfilePictureRepository,
    ProfilePictureService,
    UsersRepository,
    UsersOrganizationsRepository,
    UsersOrganizationsService,
    UsersService,
    UsersPolicy,
  ],
})
export class UsersModule {}
