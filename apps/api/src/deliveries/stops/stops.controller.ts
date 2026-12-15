import {
  Body,
  Controller,
  Delete,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  Put,
} from "@nestjs/common";
import { Session } from "@thallesp/nestjs-better-auth";
import { fromNodeHeaders } from "better-auth/node";
import type { Request as ExpressRequest } from "express";
import { ZodResponse } from "nestjs-zod";

import type { AppSession } from "@/auth/auth.config";
import { RequireOrganizationPermissions } from "@/auth/permissions.decorator";
import { ApiErrors } from "@/common/decorators/api-errors.decorator";
import { IdempotentRoute } from "@/common/decorators/idempotent-route.decorator";
import { requireActiveOrganizationId } from "@/organizations/organization-session";
import { RequireDeliveryInScope } from "@/teams/customer-scope/customer-scope.decorator";

import { DeliveryDetailResponseService } from "../delivery/delivery-detail-response.service";
import { DeliveryDetailResponseDto } from "../delivery/dto/delivery-read.dto";
import type { DeliveryDetailResponseInput } from "../delivery/dto/delivery-read.dto";
import { StopWarningsService } from "../geofencing/stop-warnings.service";
import { SetMilestoneDto, SetMilestoneParamsDto } from "./dto/milestone.dto";
import {
  CreateStopDto,
  UpdateStopDto,
  MoveStopDto,
} from "./dto/stop-operation.dto";
import { ReplaceStopPlanDto } from "./dto/stop-plan.dto";
import { MilestonesService } from "./milestones.service";
import { StopPlansService } from "./stop-plans.service";

@ApiErrors(
  HttpStatus.BAD_REQUEST,
  HttpStatus.UNAUTHORIZED,
  HttpStatus.FORBIDDEN,
  HttpStatus.INTERNAL_SERVER_ERROR
)
@RequireDeliveryInScope("id")
@Controller("deliveries")
export class StopsController {
  constructor(
    private readonly stopPlansService: StopPlansService,
    private readonly milestonesService: MilestonesService,
    private readonly detailResponse: DeliveryDetailResponseService,
    private readonly stopWarnings: StopWarningsService
  ) {}

  @ZodResponse({
    description: "Replace an ordered delivery stop plan",
    status: HttpStatus.OK,
    type: DeliveryDetailResponseDto,
  })
  @ApiErrors(HttpStatus.NOT_FOUND, HttpStatus.CONFLICT)
  @RequireOrganizationPermissions({ delivery: ["update"] })
  @Put(":id/stops")
  replaceStops(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: ReplaceStopPlanDto,
    @Session() session: AppSession,
    @Req() request: ExpressRequest
  ): Promise<DeliveryDetailResponseInput> {
    const organizationId = requireActiveOrganizationId(session);

    return this.writeStops(organizationId, request, () =>
      this.stopPlansService.replace(organizationId, id, body.stops)
    );
  }

  @ZodResponse({
    description: "Add a stop to the end of a delivery",
    status: HttpStatus.CREATED,
    type: DeliveryDetailResponseDto,
  })
  @ApiErrors(HttpStatus.NOT_FOUND, HttpStatus.CONFLICT)
  @RequireOrganizationPermissions({ delivery: ["update"] })
  @IdempotentRoute()
  @Post(":id/stops")
  createStop(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: CreateStopDto,
    @Session() session: AppSession,
    @Req() request: ExpressRequest
  ): Promise<DeliveryDetailResponseInput> {
    const organizationId = requireActiveOrganizationId(session);

    return this.writeStops(organizationId, request, () =>
      this.stopPlansService.create(organizationId, id, body)
    );
  }

  @ZodResponse({
    description: "Update supplied fields of a delivery stop",
    status: HttpStatus.OK,
    type: DeliveryDetailResponseDto,
  })
  @ApiErrors(HttpStatus.NOT_FOUND, HttpStatus.CONFLICT)
  @RequireOrganizationPermissions({ delivery: ["update"] })
  @Patch(":id/stops/:stopId")
  updateStop(
    @Param("id", ParseUUIDPipe) id: string,
    @Param("stopId", ParseUUIDPipe) stopId: string,
    @Body() body: UpdateStopDto,
    @Session() session: AppSession,
    @Req() request: ExpressRequest
  ): Promise<DeliveryDetailResponseInput> {
    const organizationId = requireActiveOrganizationId(session);

    return this.writeStops(organizationId, request, () =>
      this.stopPlansService.update(organizationId, id, stopId, body)
    );
  }

  @ZodResponse({
    description: "Remove a delivery stop",
    status: HttpStatus.OK,
    type: DeliveryDetailResponseDto,
  })
  @ApiErrors(HttpStatus.NOT_FOUND, HttpStatus.CONFLICT)
  @RequireOrganizationPermissions({ delivery: ["update"] })
  @Delete(":id/stops/:stopId")
  removeStop(
    @Param("id", ParseUUIDPipe) id: string,
    @Param("stopId", ParseUUIDPipe) stopId: string,
    @Session() session: AppSession,
    @Req() request: ExpressRequest
  ): Promise<DeliveryDetailResponseInput> {
    const organizationId = requireActiveOrganizationId(session);

    return this.writeStops(organizationId, request, () =>
      this.stopPlansService.remove(organizationId, id, stopId)
    );
  }

  @ZodResponse({
    description: "Move a delivery stop up or down",
    status: HttpStatus.OK,
    type: DeliveryDetailResponseDto,
  })
  @ApiErrors(HttpStatus.NOT_FOUND, HttpStatus.CONFLICT)
  @RequireOrganizationPermissions({ delivery: ["update"] })
  @Post(":id/stops/:stopId/move")
  moveStop(
    @Param("id", ParseUUIDPipe) id: string,
    @Param("stopId", ParseUUIDPipe) stopId: string,
    @Body() body: MoveStopDto,
    @Session() session: AppSession,
    @Req() request: ExpressRequest
  ): Promise<DeliveryDetailResponseInput> {
    const organizationId = requireActiveOrganizationId(session);

    return this.writeStops(organizationId, request, () =>
      this.stopPlansService.move(organizationId, id, stopId, body.direction)
    );
  }

  @ZodResponse({
    description: "Set or clear a stop milestone",
    status: HttpStatus.OK,
    type: DeliveryDetailResponseDto,
  })
  @ApiErrors(HttpStatus.NOT_FOUND, HttpStatus.CONFLICT)
  @RequireOrganizationPermissions({ delivery: ["update"] })
  @Put(":id/stops/:stopId/milestones/:type")
  async setMilestone(
    @Param() params: SetMilestoneParamsDto,
    @Body() body: SetMilestoneDto,
    @Session() session: AppSession,
    @Req() request: ExpressRequest
  ): Promise<DeliveryDetailResponseInput> {
    const { id, stopId, type } = params;

    const organizationId = requireActiveOrganizationId(session);

    const detail = await this.detailResponse.afterWrite(
      organizationId,
      fromNodeHeaders(request.headers),
      () =>
        this.milestonesService.set(
          organizationId,
          id,
          stopId,
          type,
          body.value,
          session.user.id
        )
    );

    return detail;
  }

  @ZodResponse({
    description:
      "Dismiss a stop's geofence warnings (arrival tapped far away, visited out of order)",
    status: HttpStatus.OK,
    type: DeliveryDetailResponseDto,
  })
  @ApiErrors(HttpStatus.NOT_FOUND)
  @RequireOrganizationPermissions({ delivery: ["update"] })
  @Post(":id/stops/:stopId/warnings/dismiss")
  dismissStopWarnings(
    @Param("id", ParseUUIDPipe) id: string,
    @Param("stopId", ParseUUIDPipe) stopId: string,
    @Session() session: AppSession,
    @Req() request: ExpressRequest
  ): Promise<DeliveryDetailResponseInput> {
    const organizationId = requireActiveOrganizationId(session);

    return this.detailResponse.afterWrite(
      organizationId,
      fromNodeHeaders(request.headers),
      async () => {
        await this.stopWarnings.dismiss(organizationId, id, stopId);

        return id;
      }
    );
  }

  /**
   * Write stops and answer with the delivery. The stop services record the
   * geocoding, distance, next-stop and push work in the outbox.
   */
  private writeStops(
    organizationId: string,
    request: ExpressRequest,
    write: () => Promise<string>
  ): Promise<DeliveryDetailResponseInput> {
    return this.detailResponse.afterWrite(
      organizationId,
      fromNodeHeaders(request.headers),
      write
    );
  }
}
