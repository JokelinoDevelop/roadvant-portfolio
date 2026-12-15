import { Body, Controller, Get, HttpStatus, Post } from "@nestjs/common";
import { Session } from "@thallesp/nestjs-better-auth";
import { ZodResponse } from "nestjs-zod";

import type { AppSession } from "@/auth/auth.config";
import { ApiErrors } from "@/common/decorators/api-errors.decorator";

import {
  AcceptLegalDocumentsDto,
  LegalAcceptanceResponseDto,
} from "./dto/legal-acceptance.dto";
import type { LegalAcceptanceResponseInput } from "./dto/legal-acceptance.dto";
import { LegalService } from "./legal.service";

/** The signed-in user's acceptance of the terms of service and privacy policy. */
@ApiErrors(
  HttpStatus.BAD_REQUEST,
  HttpStatus.UNAUTHORIZED,
  HttpStatus.INTERNAL_SERVER_ERROR
)
@Controller("legal/acceptance")
export class LegalController {
  constructor(private readonly legal: LegalService) {}

  @ZodResponse({
    description:
      "Whether the signed-in user has accepted the current terms and privacy policy",
    status: HttpStatus.OK,
    type: LegalAcceptanceResponseDto,
  })
  @Get()
  get(@Session() session: AppSession): Promise<LegalAcceptanceResponseInput> {
    return this.legal.getAcceptance(session.user.id);
  }

  @ZodResponse({
    description:
      "Record that the signed-in user accepted the given (current) versions",
    status: HttpStatus.CREATED,
    type: LegalAcceptanceResponseDto,
  })
  @ApiErrors(HttpStatus.CONFLICT)
  @Post()
  accept(
    @Body() body: AcceptLegalDocumentsDto,
    @Session() session: AppSession
  ): Promise<LegalAcceptanceResponseInput> {
    return this.legal.accept(session.user.id, body);
  }
}
