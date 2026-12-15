import {
  Body,
  Controller,
  Delete,
  HttpCode,
  HttpStatus,
  Post,
  Put,
} from "@nestjs/common";
import { Session } from "@thallesp/nestjs-better-auth";
import { ZodResponse } from "nestjs-zod";

import type { AppSession } from "@/auth/auth.config";
import { ApiErrors } from "@/common/decorators/api-errors.decorator";

import {
  ProfilePictureResponseDto,
  ProfilePictureUploadResponseDto,
  RequestProfilePictureUploadDto,
  SaveProfilePictureDto,
} from "./dto/profile-picture.dto";
import type {
  ProfilePictureResponseInput,
  ProfilePictureUploadResponseInput,
} from "./dto/profile-picture.dto";
import { ProfilePictureService } from "./profile-picture.service";

/** The signed-in user's own picture; brokers and drivers alike. */
@ApiErrors(
  HttpStatus.BAD_REQUEST,
  HttpStatus.UNAUTHORIZED,
  HttpStatus.INTERNAL_SERVER_ERROR
)
@Controller("me/profile-picture")
export class ProfilePictureController {
  constructor(private readonly profilePicture: ProfilePictureService) {}

  @ZodResponse({
    status: HttpStatus.OK,
    type: ProfilePictureUploadResponseDto,
    description: "Get a short-lived upload link for a new profile picture",
  })
  @HttpCode(HttpStatus.OK)
  @Post("uploads")
  requestUpload(
    @Body() body: RequestProfilePictureUploadDto,
    @Session() session: AppSession
  ): Promise<ProfilePictureUploadResponseInput> {
    return this.profilePicture.requestUpload(session.user.id, body);
  }

  @ZodResponse({
    status: HttpStatus.OK,
    type: ProfilePictureResponseDto,
    description:
      "Make an uploaded picture the profile picture, replacing the previous one",
  })
  @ApiErrors(HttpStatus.CONFLICT)
  @Put()
  save(
    @Body() body: SaveProfilePictureDto,
    @Session() session: AppSession
  ): Promise<ProfilePictureResponseInput> {
    return this.profilePicture.save(session.user.id, body.pictureId);
  }

  @HttpCode(HttpStatus.NO_CONTENT)
  @Delete()
  remove(@Session() session: AppSession): Promise<void> {
    return this.profilePicture.remove(session.user.id);
  }
}
