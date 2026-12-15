import {
  Body,
  Controller,
  Get,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
} from "@nestjs/common";
import { Session } from "@thallesp/nestjs-better-auth";
import { ZodResponse } from "nestjs-zod";

import type { AppSession } from "@/auth/auth.config";
import { ApiErrors } from "@/common/decorators/api-errors.decorator";
import { TrackingPointsService } from "@/deliveries/tracking/tracking-points.service";
import {
  TrackingSessionsService,
  stopTrackingCommandSchema,
} from "@/deliveries/tracking/tracking-sessions.service";

import { CurrentTrackingResponseDto } from "./dto/current-tracking.dto";
import type { CurrentTrackingResponseInput } from "./dto/current-tracking.dto";
import {
  StartTrackingDto,
  TrackingSessionResponseDto,
} from "./dto/start-tracking.dto";
import type { TrackingSessionResponseInput } from "./dto/start-tracking.dto";
import { StopTrackingDto } from "./dto/stop-tracking.dto";
import {
  UploadTrackingPointsDto,
  UploadTrackingPointsResponseDto,
} from "./dto/upload-tracking-points.dto";
import type { UploadTrackingPointsResponseInput } from "./dto/upload-tracking-points.dto";

@ApiErrors(
  HttpStatus.BAD_REQUEST,
  HttpStatus.UNAUTHORIZED,
  HttpStatus.NOT_FOUND,
  HttpStatus.CONFLICT,
  HttpStatus.PAYLOAD_TOO_LARGE,
  HttpStatus.INTERNAL_SERVER_ERROR
)
@Controller("driver")
export class DriverTrackingController {
  constructor(
    private readonly sessions: TrackingSessionsService,
    private readonly points: TrackingPointsService
  ) {}

  @Post("deliveries/:requestId/tracking-sessions")
  @ZodResponse({
    status: HttpStatus.CREATED,
    type: TrackingSessionResponseDto,
    description: "Start or resume tracking for an accepted assignment",
  })
  start(
    @Session() session: AppSession,
    @Param("requestId", ParseUUIDPipe) requestId: string,
    @Body() body: StartTrackingDto
  ): Promise<TrackingSessionResponseInput> {
    return this.sessions.start(session.user.id, requestId.toLowerCase(), body);
  }

  @Get("tracking/current")
  @ZodResponse({
    status: HttpStatus.OK,
    type: CurrentTrackingResponseDto,
    description: "Find the driver's open logical session",
  })
  current(
    @Session() session: AppSession
  ): Promise<CurrentTrackingResponseInput> {
    return this.sessions.current(session.user.id);
  }

  @Get("tracking/sessions/:sessionId")
  @ZodResponse({
    status: HttpStatus.OK,
    type: TrackingSessionResponseDto,
    description: "Reconcile an own session, including ended sessions",
  })
  get(
    @Session() session: AppSession,
    @Param("sessionId", ParseUUIDPipe) sessionId: string
  ): Promise<TrackingSessionResponseInput> {
    return this.sessions.get(session.user.id, sessionId.toLowerCase());
  }

  @Post("tracking/sessions/:sessionId/stop")
  @ZodResponse({
    status: HttpStatus.OK,
    type: TrackingSessionResponseDto,
    description:
      "Stop local tracking or explicitly recover an own session online",
  })
  stop(
    @Session() session: AppSession,
    @Param("sessionId", ParseUUIDPipe) sessionId: string,
    @Body() body: StopTrackingDto
  ): Promise<TrackingSessionResponseInput> {
    return this.sessions.stop(
      session.user.id,
      sessionId.toLowerCase(),
      stopTrackingCommandSchema.parse(body)
    );
  }

  @Post("tracking/sessions/:sessionId/points")
  @ZodResponse({
    status: HttpStatus.OK,
    type: UploadTrackingPointsResponseDto,
    description:
      "Upload up to 500 original-installation fixes with permanent per-point results",
  })
  upload(
    @Session() session: AppSession,
    @Param("sessionId", ParseUUIDPipe) sessionId: string,
    @Body() body: UploadTrackingPointsDto
  ): Promise<UploadTrackingPointsResponseInput> {
    return this.points.upload(session.user.id, sessionId.toLowerCase(), body);
  }
}
