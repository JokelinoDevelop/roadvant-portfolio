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
import { ApiErrors } from "@/common/decorators/api-errors.decorator";
import { IdempotentRoute } from "@/common/decorators/idempotent-route.decorator";
import { DeliveryMessagesService } from "@/deliveries/messages/delivery-messages.service";
import {
  DeliveryMessageDto,
  DeliveryMessagesQueryDto,
  DeliveryMessagesResponseDto,
  MarkDeliveryMessagesReadDto,
  SendDeliveryMessageDto,
} from "@/deliveries/messages/dto/delivery-messages.dto";
import type {
  DeliveryMessageInput,
  DeliveryMessagesResponseInput,
} from "@/deliveries/messages/dto/delivery-messages.dto";

import { DriverUnreadMessagesDto } from "./dto/driver-messages.dto";
import type { DriverUnreadMessagesInput } from "./dto/driver-messages.dto";

/** The chat of the driver's accepted delivery, keyed by their assignment. */
@ApiErrors(
  HttpStatus.BAD_REQUEST,
  HttpStatus.UNAUTHORIZED,
  HttpStatus.INTERNAL_SERVER_ERROR
)
@Controller("driver")
export class DriverMessagesController {
  constructor(private readonly messages: DeliveryMessagesService) {}

  @ZodResponse({
    status: HttpStatus.OK,
    type: DriverUnreadMessagesDto,
    description: "Unread broker messages per assignment the driver holds",
  })
  @Get("messages/unread")
  unread(@Session() session: AppSession): Promise<DriverUnreadMessagesInput> {
    return this.messages.driverUnreadCounts(session.user.id);
  }

  @ZodResponse({
    status: HttpStatus.OK,
    type: DeliveryMessagesResponseDto,
    description: "A page of the delivery's chat, newest first",
  })
  @ApiErrors(HttpStatus.NOT_FOUND)
  @Get("deliveries/:requestId/messages")
  list(
    @Param("requestId", ParseUUIDPipe) requestId: string,
    @Query() query: DeliveryMessagesQueryDto,
    @Session() session: AppSession
  ): Promise<DeliveryMessagesResponseInput> {
    return this.messages.listForDriver(session.user.id, requestId, query);
  }

  @ZodResponse({
    status: HttpStatus.CREATED,
    type: DeliveryMessageDto,
    description: "Send a chat message to the broker",
  })
  @ApiErrors(HttpStatus.NOT_FOUND, HttpStatus.CONFLICT)
  @IdempotentRoute()
  @Post("deliveries/:requestId/messages")
  send(
    @Param("requestId", ParseUUIDPipe) requestId: string,
    @Body() body: SendDeliveryMessageDto,
    @Session() session: AppSession
  ): Promise<DeliveryMessageInput> {
    return this.messages.sendAsDriver(session.user.id, requestId, body);
  }

  @ApiErrors(HttpStatus.NOT_FOUND)
  @HttpCode(HttpStatus.NO_CONTENT)
  @Post("deliveries/:requestId/messages/read")
  async markRead(
    @Param("requestId", ParseUUIDPipe) requestId: string,
    @Body() body: MarkDeliveryMessagesReadDto,
    @Session() session: AppSession
  ): Promise<void> {
    await this.messages.markReadAsDriver(
      session.user.id,
      requestId,
      body.messageId
    );
  }
}
