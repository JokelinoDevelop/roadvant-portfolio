import {
  Controller,
  Get,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from "@nestjs/common";
import { Session } from "@thallesp/nestjs-better-auth";
import { ZodResponse } from "nestjs-zod";

import type { AppSession } from "@/auth/auth.config";
import { ApiErrors } from "@/common/decorators/api-errors.decorator";
import { DriverDecisionsService } from "@/deliveries/driver-requests/driver-decisions.service";

import { DriverReadsService } from "../reads/driver-reads.service";
import { verifiedEmail } from "../verified-email";
import { DriverRequestSeenService } from "./driver-request-seen.service";
import type { DriverActionResponseInput } from "./dto/driver-action.dto";
import { DriverActionResponseDto } from "./dto/driver-action.dto";
import type { DriverRequestSeenResponseInput } from "./dto/driver-request-seen.dto";
import { DriverRequestSeenResponseDto } from "./dto/driver-request-seen.dto";
import type { DriverRequestDetailResponseInput } from "./dto/get-driver-request.dto";
import { DriverRequestDetailResponseDto } from "./dto/get-driver-request.dto";
import type { DriverRequestListResponseInput } from "./dto/list-driver-requests.dto";
import {
  DriverRequestListQueryDto,
  DriverRequestListResponseDto,
} from "./dto/list-driver-requests.dto";

@ApiErrors(
  HttpStatus.BAD_REQUEST,
  HttpStatus.UNAUTHORIZED,
  HttpStatus.NOT_FOUND,
  HttpStatus.CONFLICT,
  HttpStatus.INTERNAL_SERVER_ERROR
)
@Controller("driver/requests")
export class DriverRequestsController {
  constructor(
    private readonly driverReadsService: DriverReadsService,
    private readonly driverDecisionsService: DriverDecisionsService,
    private readonly driverRequestSeenService: DriverRequestSeenService
  ) {}

  @ZodResponse({
    description: "List requests for the signed-in driver",
    status: HttpStatus.OK,
    type: DriverRequestListResponseDto,
  })
  @Get()
  list(
    @Query() query: DriverRequestListQueryDto,
    @Session() session: AppSession
  ): Promise<DriverRequestListResponseInput> {
    return this.driverReadsService.listForDriver(
      session.user.id,
      verifiedEmail(session),
      query.page,
      query.pageSize,
      query.view,
      query.latitude !== undefined && query.longitude !== undefined
        ? { latitude: query.latitude, longitude: query.longitude }
        : undefined
    );
  }

  @ZodResponse({
    description: "Get a driver request and current stops",
    status: HttpStatus.OK,
    type: DriverRequestDetailResponseDto,
  })
  @ApiErrors(HttpStatus.NOT_FOUND)
  @Get(":requestId")
  get(
    @Param("requestId", ParseUUIDPipe) requestId: string,
    @Session() session: AppSession
  ): Promise<DriverRequestDetailResponseInput> {
    const email = verifiedEmail(session);

    return this.driverReadsService.getForDriver(
      session.user.id,
      email,
      requestId
    );
  }

  @ZodResponse({
    description:
      "Mark a driver request as seen; idempotent, the first call's time is kept",
    status: HttpStatus.OK,
    type: DriverRequestSeenResponseDto,
  })
  @ApiErrors(HttpStatus.NOT_FOUND)
  @Post(":requestId/seen")
  markSeen(
    @Param("requestId", ParseUUIDPipe) requestId: string,
    @Session() session: AppSession
  ): Promise<DriverRequestSeenResponseInput> {
    return this.driverRequestSeenService.markSeen(
      session.user.id,
      verifiedEmail(session),
      requestId
    );
  }

  @ZodResponse({
    description: "Accept a driver request",
    status: HttpStatus.OK,
    type: DriverActionResponseDto,
  })
  @ApiErrors(HttpStatus.NOT_FOUND, HttpStatus.CONFLICT)
  @Post(":requestId/accept")
  accept(
    @Param("requestId", ParseUUIDPipe) requestId: string,
    @Session() session: AppSession
  ): Promise<DriverActionResponseInput> {
    const email = verifiedEmail(session);

    return this.driverDecisionsService.accept(
      session.user.id,
      email,
      requestId
    );
  }

  @ZodResponse({
    description: "Decline a driver request",
    status: HttpStatus.OK,
    type: DriverActionResponseDto,
  })
  @ApiErrors(HttpStatus.NOT_FOUND, HttpStatus.CONFLICT)
  @Post(":requestId/decline")
  decline(
    @Param("requestId", ParseUUIDPipe) requestId: string,
    @Session() session: AppSession
  ): Promise<DriverActionResponseInput> {
    const email = verifiedEmail(session);

    return this.driverDecisionsService.decline(
      session.user.id,
      email,
      requestId
    );
  }
}
