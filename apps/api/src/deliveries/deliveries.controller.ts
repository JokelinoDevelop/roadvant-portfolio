import {
  Body,
  Controller,
  Get,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  Query,
} from "@nestjs/common";
import { AuthService, Session } from "@thallesp/nestjs-better-auth";
import { fromNodeHeaders } from "better-auth/node";
import type { Request as ExpressRequest } from "express";
import { ZodResponse } from "nestjs-zod";

import type { AppSession, Auth } from "@/auth/auth.config";
import { RequireOrganizationPermissions } from "@/auth/permissions.decorator";
import { assertMayWriteRates, sendsAny } from "@/auth/rate-write-access";
import { ApiErrors } from "@/common/decorators/api-errors.decorator";
import { IdempotentRoute } from "@/common/decorators/idempotent-route.decorator";
import { requireActiveOrganizationId } from "@/organizations/organization-session";
import type { CustomerScope } from "@/teams/customer-scope/customer-scope";
import {
  ActiveCustomerScope,
  RequireDeliveryInScope,
  WithCustomerScope,
} from "@/teams/customer-scope/customer-scope.decorator";

import { DeliveriesService } from "./delivery/deliveries.service";
import { DeliveryDetailResponseService } from "./delivery/delivery-detail-response.service";
import { DeliveryDuplicationService } from "./delivery/delivery-duplication.service";
import { DeliveryListResponseService } from "./delivery/delivery-list-response.service";
import { DeliveryQueriesService } from "./delivery/delivery-queries.service";
import { DeliveryBoardSummaryResponseDto } from "./delivery/dto/delivery-board-summary.dto";
import type { DeliveryBoardSummaryResponseInput } from "./delivery/dto/delivery-board-summary.dto";
import {
  DeliveryListQueryDto,
  DeliveryListResponseDto,
} from "./delivery/dto/delivery-list.dto";
import type { DeliveryListResponseInput } from "./delivery/dto/delivery-list.dto";
import {
  DeliveryLivePositionsQueryDto,
  DeliveryLivePositionsResponseDto,
} from "./delivery/dto/delivery-live-positions.dto";
import type { DeliveryLivePositionsResponseInput } from "./delivery/dto/delivery-live-positions.dto";
import { DeliveryDetailResponseDto } from "./delivery/dto/delivery-read.dto";
import type { DeliveryDetailResponseInput } from "./delivery/dto/delivery-read.dto";
import {
  CreateDeliveryDto,
  UpdateDeliveryDto,
} from "./delivery/dto/delivery-write.dto";
import { DuplicateDeliveryDto } from "./delivery/dto/duplicate-delivery.dto";

/** The fields that set a load's pay; writing them needs `rate:update`. */
const DELIVERY_RATE_FIELDS = [
  "rateCents",
  "carrierRateCents",
  "driverPayCents",
] as const;

@ApiErrors(
  HttpStatus.BAD_REQUEST,
  HttpStatus.UNAUTHORIZED,
  HttpStatus.FORBIDDEN,
  HttpStatus.INTERNAL_SERVER_ERROR
)
@Controller("deliveries")
export class DeliveriesController {
  constructor(
    private readonly deliveriesService: DeliveriesService,
    private readonly duplication: DeliveryDuplicationService,
    private readonly queries: DeliveryQueriesService,
    private readonly detailResponse: DeliveryDetailResponseService,
    private readonly listResponse: DeliveryListResponseService,
    private readonly authService: AuthService<Auth>
  ) {}

  @ZodResponse({
    description: "List deliveries in the active organization",
    status: HttpStatus.OK,
    type: DeliveryListResponseDto,
  })
  @RequireOrganizationPermissions({ delivery: ["read"] })
  @WithCustomerScope()
  @Get()
  list(
    @Query() query: DeliveryListQueryDto,
    @Session() session: AppSession,
    @ActiveCustomerScope() scope: CustomerScope,
    @Req() request: ExpressRequest
  ): Promise<DeliveryListResponseInput> {
    const organizationId = requireActiveOrganizationId(session);

    return this.listResponse.list(
      organizationId,
      session.user.id,
      scope,
      query,
      fromNodeHeaders(request.headers)
    );
  }

  @ZodResponse({
    description: "Create a delivery",
    status: HttpStatus.CREATED,
    type: DeliveryDetailResponseDto,
  })
  @ApiErrors(HttpStatus.CONFLICT)
  @RequireOrganizationPermissions({ delivery: ["create"] })
  @WithCustomerScope()
  @IdempotentRoute()
  @Post()
  async create(
    @Body() body: CreateDeliveryDto,
    @Session() session: AppSession,
    @ActiveCustomerScope() scope: CustomerScope,
    @Req() request: ExpressRequest
  ): Promise<DeliveryDetailResponseInput> {
    const organizationId = requireActiveOrganizationId(session);
    const headers = fromNodeHeaders(request.headers);

    await assertMayWriteRates(
      this.authService,
      organizationId,
      headers,
      sendsAny(body, DELIVERY_RATE_FIELDS)
    );

    const detail = await this.detailResponse.afterWrite(
      organizationId,
      headers,
      () =>
        this.deliveriesService.create(
          organizationId,
          session.user.id,
          scope,
          body
        )
    );

    return detail;
  }

  // Declared before `:id`, which would otherwise claim this path.
  @ZodResponse({
    description:
      "Headline figures for the dispatch board: open loads by stage and today's work",
    status: HttpStatus.OK,
    type: DeliveryBoardSummaryResponseDto,
  })
  @RequireOrganizationPermissions({ delivery: ["read"] })
  @WithCustomerScope()
  @Get("board-summary")
  boardSummary(
    @Session() session: AppSession,
    @ActiveCustomerScope() scope: CustomerScope
  ): Promise<DeliveryBoardSummaryResponseInput> {
    return this.queries.boardSummary(
      requireActiveOrganizationId(session),
      session.user.id,
      scope
    );
  }

  @ZodResponse({
    description:
      "Latest saved position of each tracked delivery the list filters select",
    status: HttpStatus.OK,
    type: DeliveryLivePositionsResponseDto,
  })
  @RequireOrganizationPermissions({ delivery: ["read"] })
  @WithCustomerScope()
  @Get("live-positions")
  livePositions(
    @Query() query: DeliveryLivePositionsQueryDto,
    @Session() session: AppSession,
    @ActiveCustomerScope() scope: CustomerScope
  ): Promise<DeliveryLivePositionsResponseInput> {
    return this.queries.livePositions(
      requireActiveOrganizationId(session),
      session.user.id,
      scope,
      query
    );
  }

  @ZodResponse({
    description: "Get delivery details",
    status: HttpStatus.OK,
    type: DeliveryDetailResponseDto,
  })
  @ApiErrors(HttpStatus.NOT_FOUND)
  @RequireOrganizationPermissions({ delivery: ["read"] })
  @RequireDeliveryInScope("id")
  @Get(":id")
  get(
    @Param("id", ParseUUIDPipe) id: string,
    @Session() session: AppSession,
    @Req() request: ExpressRequest
  ): Promise<DeliveryDetailResponseInput> {
    const organizationId = requireActiveOrganizationId(session);

    return this.detailResponse.withAllowedActions(
      organizationId,
      fromNodeHeaders(request.headers),
      () => this.queries.get(organizationId, id)
    );
  }

  @ZodResponse({
    description: "Update delivery details",
    status: HttpStatus.OK,
    type: DeliveryDetailResponseDto,
  })
  @ApiErrors(HttpStatus.NOT_FOUND, HttpStatus.CONFLICT)
  @RequireOrganizationPermissions({ delivery: ["update"] })
  @RequireDeliveryInScope("id")
  @Patch(":id")
  async update(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: UpdateDeliveryDto,
    @Session() session: AppSession,
    @ActiveCustomerScope() scope: CustomerScope,
    @Req() request: ExpressRequest
  ): Promise<DeliveryDetailResponseInput> {
    const organizationId = requireActiveOrganizationId(session);
    const headers = fromNodeHeaders(request.headers);

    await assertMayWriteRates(
      this.authService,
      organizationId,
      headers,
      sendsAny(body, DELIVERY_RATE_FIELDS)
    );

    return this.detailResponse.afterWrite(organizationId, headers, () =>
      this.deliveriesService.update(
        organizationId,
        id,
        { actorId: session.user.id, scope },
        body
      )
    );
  }

  @ZodResponse({
    description:
      "Start a new draft from a delivery: its customer, references, load details and stop places, without dates or progress",
    status: HttpStatus.CREATED,
    type: DeliveryDetailResponseDto,
  })
  @ApiErrors(HttpStatus.NOT_FOUND, HttpStatus.CONFLICT)
  @RequireOrganizationPermissions({ delivery: ["create"] })
  @RequireDeliveryInScope("id")
  @IdempotentRoute()
  @Post(":id/duplicate")
  async duplicate(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: DuplicateDeliveryDto,
    @Session() session: AppSession,
    @ActiveCustomerScope() scope: CustomerScope,
    @Req() request: ExpressRequest
  ): Promise<DeliveryDetailResponseInput> {
    const organizationId = requireActiveOrganizationId(session);

    const detail = await this.detailResponse.afterWrite(
      organizationId,
      fromNodeHeaders(request.headers),
      () =>
        this.duplication.duplicate(
          organizationId,
          id,
          { actorId: session.user.id, scope },
          body
        )
    );

    return detail;
  }

  @ZodResponse({
    description: "Complete a delivery",
    status: HttpStatus.OK,
    type: DeliveryDetailResponseDto,
  })
  @ApiErrors(HttpStatus.NOT_FOUND, HttpStatus.CONFLICT)
  @RequireOrganizationPermissions({ delivery: ["update"] })
  @RequireDeliveryInScope("id")
  @Post(":id/complete")
  async complete(
    @Param("id", ParseUUIDPipe) id: string,
    @Session() session: AppSession,
    @Req() request: ExpressRequest
  ): Promise<DeliveryDetailResponseInput> {
    const organizationId = requireActiveOrganizationId(session);

    const detail = await this.detailResponse.complete(
      organizationId,
      id,
      session.user.id,
      fromNodeHeaders(request.headers)
    );

    return detail;
  }

  @ZodResponse({
    description: "Cancel a delivery",
    status: HttpStatus.OK,
    type: DeliveryDetailResponseDto,
  })
  @ApiErrors(HttpStatus.NOT_FOUND, HttpStatus.CONFLICT)
  @RequireOrganizationPermissions({ delivery: ["cancel"] })
  @RequireDeliveryInScope("id")
  @Post(":id/cancel")
  async cancel(
    @Param("id", ParseUUIDPipe) id: string,
    @Session() session: AppSession,
    @Req() request: ExpressRequest
  ): Promise<DeliveryDetailResponseInput> {
    const organizationId = requireActiveOrganizationId(session);

    const detail = await this.detailResponse.cancel(
      organizationId,
      id,
      session.user.id,
      fromNodeHeaders(request.headers)
    );

    return detail;
  }
}
