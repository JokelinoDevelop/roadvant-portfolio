import {
  Controller,
  Get,
  Header,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Redirect,
  Res,
} from "@nestjs/common";
import { ApiExcludeController } from "@nestjs/swagger";
import { SkipThrottle } from "@nestjs/throttler";
import { AllowAnonymous } from "@thallesp/nestjs-better-auth";
import type { Response } from "express";

import {
  PROFILE_PICTURE_VIEW_URL_TTL_SECONDS,
  ProfilePictureService,
} from "./profile-picture.service";

/** Cached a minute less than the link it redirects to lives. */
const REDIRECT_MAX_AGE_SECONDS = PROFILE_PICTURE_VIEW_URL_TTL_SECONDS - 60;

/**
 * Serves the address stored in `user.image`. Image elements cannot attach the
 * session (the mobile app holds it outside any cookie jar), so the address is
 * an unguessable capability, handed out only to people allowed to see the
 * user, like the storage link it redirects to. A page of avatars requests
 * many at once, so the global rate limits, sized for API calls, are skipped.
 */
@AllowAnonymous()
@ApiExcludeController()
@SkipThrottle({ long: true, medium: true, short: true })
@Controller("profile-pictures")
export class ProfilePictureFilesController {
  constructor(private readonly profilePicture: ProfilePictureService) {}

  @Get(":userId/:pictureId")
  // Helmet's same-origin default would stop the web app, on its own origin,
  // from rendering the picture.
  @Header("Cross-Origin-Resource-Policy", "cross-origin")
  @Redirect()
  async open(
    @Param("userId", ParseUUIDPipe) userId: string,
    @Param("pictureId", ParseUUIDPipe) pictureId: string,
    @Res({ passthrough: true }) response: Response
  ) {
    const url = await this.profilePicture.createViewUrl(userId, pictureId);

    // Only a redirect is cached; a failure must not outlive its cause.
    response.setHeader(
      "Cache-Control",
      `private, max-age=${REDIRECT_MAX_AGE_SECONDS}`
    );

    return { statusCode: HttpStatus.FOUND, url };
  }
}
