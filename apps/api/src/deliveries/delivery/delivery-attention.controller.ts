import {
  Body,
  Controller,
  Delete,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
} from "@nestjs/common";
import { Session } from "@thallesp/nestjs-better-auth";
import { ZodResponse } from "nestjs-zod";

import type { AppSession } from "@/auth/auth.config";
import { RequireOrganizationPermissions } from "@/auth/permissions.decorator";
import { ApiErrors } from "@/common/decorators/api-errors.decorator";
import { requireActiveOrganizationId } from "@/organizations/organization-session";
import { RequireDeliveryInScope } from "@/teams/customer-scope/customer-scope.decorator";

import { DeliveryAttentionSnoozeService } from "./delivery-attention-snooze.service";
import {
  AttentionSnoozeResponseDto,
  SnoozeAttentionDto,
} from "./dto/attention-snooze.dto";
import type { AttentionSnoozeResponseInput } from "./dto/attention-snooze.dto";

@ApiErrors(
  HttpStatus.BAD_REQUEST,
  HttpStatus.UNAUTHORIZED,
  HttpStatus.FORBIDDEN,
  HttpStatus.NOT_FOUND,
  HttpStatus.INTERNAL_SERVER_ERROR
)
@RequireOrganizationPermissions({ delivery: ["update"] })
@RequireDeliveryInScope("id")
@Controller("deliveries")
export class DeliveryAttentionController {
  constructor(private readonly snoozes: DeliveryAttentionSnoozeService) {}

  @ZodResponse({
    description:
      "Set an open delivery aside in Needs attention until a time within a week",
    status: HttpStatus.OK,
    type: AttentionSnoozeResponseDto,
  })
  @ApiErrors(HttpStatus.CONFLICT)
  @Post(":id/attention/snooze")
  snooze(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: SnoozeAttentionDto,
    @Session() session: AppSession
  ): Promise<AttentionSnoozeResponseInput> {
    return this.snoozes.snooze(
      requireActiveOrganizationId(session),
      id,
      new Date(body.until)
    );
  }

  @ZodResponse({
    description: "End a delivery's Needs attention snooze",
    status: HttpStatus.OK,
    type: AttentionSnoozeResponseDto,
  })
  @Delete(":id/attention/snooze")
  endSnooze(
    @Param("id", ParseUUIDPipe) id: string,
    @Session() session: AppSession
  ): Promise<AttentionSnoozeResponseInput> {
    return this.snoozes.end(requireActiveOrganizationId(session), id);
  }
}
