import { Controller, Get, Header, HttpStatus, Param } from "@nestjs/common";
import { Throttle, minutes } from "@nestjs/throttler";
import { AllowAnonymous } from "@thallesp/nestjs-better-auth";
import { ZodResponse } from "nestjs-zod";

import { ApiErrors } from "@/common/decorators/api-errors.decorator";

import { PublicTrackingResponseDto } from "./dto/public-tracking.dto";
import type { PublicTrackingResponse } from "./dto/public-tracking.dto";
import { PublicTrackingService } from "./public-tracking.service";

/** Per client address; a polling page uses a handful of requests an hour. */
export const PUBLIC_TRACKING_RATE_LIMIT = 30;

@ApiErrors(
  HttpStatus.NOT_FOUND,
  HttpStatus.TOO_MANY_REQUESTS,
  HttpStatus.INTERNAL_SERVER_ERROR
)
@AllowAnonymous()
@Controller("public/tracking")
export class PublicTrackingController {
  constructor(private readonly publicTracking: PublicTrackingService) {}

  @ZodResponse({
    description: "Allow-listed live status for a shared delivery",
    status: HttpStatus.OK,
    type: PublicTrackingResponseDto,
  })
  @Header("Cache-Control", "no-store")
  @Header("X-Robots-Tag", "noindex, nofollow")
  @Throttle({
    short: {
      blockDuration: minutes(1),
      limit: PUBLIC_TRACKING_RATE_LIMIT,
      ttl: minutes(1),
    },
  })
  @Get(":token")
  get(@Param("token") token: string): Promise<PublicTrackingResponse> {
    return this.publicTracking.get(token);
  }
}
