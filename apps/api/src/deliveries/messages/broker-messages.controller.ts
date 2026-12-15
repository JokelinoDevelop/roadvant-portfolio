import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from "@nestjs/common";
import { Session } from "@thallesp/nestjs-better-auth";
import { ZodResponse } from "nestjs-zod";

import type { AppSession } from "@/auth/auth.config";
import { RequireOrganizationPermissions } from "@/auth/permissions.decorator";
import { ApiErrors } from "@/common/decorators/api-errors.decorator";
import { IdempotentRoute } from "@/common/decorators/idempotent-route.decorator";
import { AllowedWhileDeletionScheduled } from "@/core/organization-lock/organization-lock.decorator";
import { requireActiveOrganizationId } from "@/organizations/organization-session";
import type { CustomerScope } from "@/teams/customer-scope/customer-scope";
import {
  ActiveCustomerScope,
  RequireDeliveryInScope,
  WithCustomerScope,
} from "@/teams/customer-scope/customer-scope.decorator";

import { DeliveryMessagesService } from "./delivery-messages.service";
import {
  DeliveryMessageDto,
  DeliveryMessagesQueryDto,
  DeliveryMessagesResponseDto,
  DeliveryUnreadMessagesDto,
  MarkDeliveryMessagesReadDto,
  SendDeliveryMessageDto,
} from "./dto/delivery-messages.dto";
import type {
  DeliveryMessageInput,
  DeliveryMessagesResponseInput,
  DeliveryUnreadMessagesInput,
} from "./dto/delivery-messages.dto";

/** Everyone who may read a delivery takes part in its chat. */
@ApiErrors(
  HttpStatus.BAD_REQUEST,
  HttpStatus.UNAUTHORIZED,
  HttpStatus.FORBIDDEN,
  HttpStatus.INTERNAL_SERVER_ERROR
)
@RequireOrganizationPermissions({ delivery: ["read"] })
@Controller("deliveries")
export class BrokerMessagesController {
  constructor(private readonly messages: DeliveryMessagesService) {}

  @ZodResponse({
    description:
      "Unread driver messages per open delivery for the signed-in user",
    status: HttpStatus.OK,
    type: DeliveryUnreadMessagesDto,
  })
  @WithCustomerScope()
  @Get("messages/unread")
  unread(
    @Session() session: AppSession,
    @ActiveCustomerScope() scope: CustomerScope
  ): Promise<DeliveryUnreadMessagesInput> {
    return this.messages.brokerUnreadCounts(
      requireActiveOrganizationId(session),
      session.user.id,
      scope
    );
  }

  @ZodResponse({
    description: "A page of the delivery's chat, newest first",
    status: HttpStatus.OK,
    type: DeliveryMessagesResponseDto,
  })
  @ApiErrors(HttpStatus.NOT_FOUND)
  @RequireDeliveryInScope("deliveryId")
  @Get(":deliveryId/messages")
  list(
    @Param("deliveryId", ParseUUIDPipe) deliveryId: string,
    @Query() query: DeliveryMessagesQueryDto,
    @Session() session: AppSession
  ): Promise<DeliveryMessagesResponseInput> {
    return this.messages.listForBroker(
      requireActiveOrganizationId(session),
      session.user.id,
      deliveryId,
      query
    );
  }

  @ZodResponse({
    description: "Send a chat message to the delivery's driver",
    status: HttpStatus.CREATED,
    type: DeliveryMessageDto,
  })
  @ApiErrors(HttpStatus.NOT_FOUND, HttpStatus.CONFLICT)
  @RequireDeliveryInScope("deliveryId")
  @IdempotentRoute()
  @Post(":deliveryId/messages")
  send(
    @Param("deliveryId", ParseUUIDPipe) deliveryId: string,
    @Body() body: SendDeliveryMessageDto,
    @Session() session: AppSession
  ): Promise<DeliveryMessageInput> {
    return this.messages.sendAsBroker(
      requireActiveOrganizationId(session),
      session.user.id,
      deliveryId,
      body
    );
  }

  @ApiErrors(HttpStatus.NOT_FOUND)
  @HttpCode(HttpStatus.NO_CONTENT)
  // Personal read state and preferences, not organization data.
  @AllowedWhileDeletionScheduled()
  @RequireDeliveryInScope("deliveryId")
  @Post(":deliveryId/messages/read")
  async markRead(
    @Param("deliveryId", ParseUUIDPipe) deliveryId: string,
    @Body() body: MarkDeliveryMessagesReadDto,
    @Session() session: AppSession
  ): Promise<void> {
    await this.messages.markReadAsBroker(
      requireActiveOrganizationId(session),
      session.user.id,
      deliveryId,
      body.messageId
    );
  }
}
