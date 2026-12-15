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
import { DriverCheckInsService } from "@/deliveries/check-ins/driver-check-ins.service";
import {
  AnswerCheckInDto,
  DriverCheckInResponseDto,
  OpenDriverCheckInResponseDto,
} from "@/deliveries/check-ins/dto/check-in.dto";
import type {
  DriverCheckInInput,
  OpenDriverCheckInInput,
} from "@/deliveries/check-ins/dto/check-in.dto";

/** Check-ins on the driver's accepted delivery, keyed by their assignment. */
@ApiErrors(
  HttpStatus.BAD_REQUEST,
  HttpStatus.UNAUTHORIZED,
  HttpStatus.NOT_FOUND,
  HttpStatus.INTERNAL_SERVER_ERROR
)
@Controller("driver/deliveries")
export class DriverCheckInsController {
  constructor(private readonly checkIns: DriverCheckInsService) {}

  @ZodResponse({
    status: HttpStatus.OK,
    type: OpenDriverCheckInResponseDto,
    description: "The check-in waiting for the driver's reply, if any",
  })
  @Get(":requestId/check-in")
  findOpen(
    @Param("requestId", ParseUUIDPipe) requestId: string,
    @Session() session: AppSession
  ): Promise<OpenDriverCheckInInput> {
    return this.checkIns.findOpen(session.user.id, requestId);
  }

  @ZodResponse({
    status: HttpStatus.OK,
    type: DriverCheckInResponseDto,
    description:
      "Answer a check-in; retrying with the same commandId records it once",
  })
  @ApiErrors(HttpStatus.CONFLICT)
  @Post(":requestId/check-ins/:checkInId/answer")
  answer(
    @Param("requestId", ParseUUIDPipe) requestId: string,
    @Param("checkInId", ParseUUIDPipe) checkInId: string,
    @Body() body: AnswerCheckInDto,
    @Session() session: AppSession
  ): Promise<DriverCheckInInput> {
    return this.checkIns.answer(session.user.id, requestId, checkInId, body);
  }
}
