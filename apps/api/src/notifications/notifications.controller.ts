import {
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
import { AllowedWhileDeletionScheduled } from "@/core/organization-lock/organization-lock.decorator";
import { requireActiveOrganizationId } from "@/organizations/organization-session";
import type { CustomerScope } from "@/teams/customer-scope/customer-scope";
import {
  ActiveCustomerScope,
  WithCustomerScope,
} from "@/teams/customer-scope/customer-scope.decorator";

import {
  MarkNotificationsReadQueryDto,
  NotificationsQueryDto,
  NotificationsResponseDto,
  UnreadNotificationsByDeliveryDto,
  UnreadNotificationsCountDto,
} from "./dto/notifications.dto";
import type {
  NotificationsResponseInput,
  UnreadNotificationsByDeliveryInput,
  UnreadNotificationsCountInput,
} from "./dto/notifications.dto";
import type { InboxScope } from "./notifications.repository";
import { NotificationsService } from "./notifications.service";

function inboxOf(
  session: AppSession,
  customerScope: CustomerScope
): InboxScope {
  return {
    organizationId: requireActiveOrganizationId(session),
    recipientUserId: session.user.id,
    customerScope,
  };
}

/** The signed-in user's notifications in their active organization. */
@ApiErrors(
  HttpStatus.BAD_REQUEST,
  HttpStatus.UNAUTHORIZED,
  HttpStatus.FORBIDDEN,
  HttpStatus.INTERNAL_SERVER_ERROR
)
@RequireOrganizationPermissions({ delivery: ["read"] })
@WithCustomerScope()
@Controller("notifications")
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @ZodResponse({
    description: "A page of the signed-in user's notifications, newest first",
    status: HttpStatus.OK,
    type: NotificationsResponseDto,
  })
  @Get()
  list(
    @Query() query: NotificationsQueryDto,
    @Session() session: AppSession,
    @ActiveCustomerScope() scope: CustomerScope
  ): Promise<NotificationsResponseInput> {
    return this.notifications.list(inboxOf(session, scope), query);
  }

  @ZodResponse({
    description: "How many of the signed-in user's notifications are unread",
    status: HttpStatus.OK,
    type: UnreadNotificationsCountDto,
  })
  @Get("unread-count")
  unreadCount(
    @Session() session: AppSession,
    @ActiveCustomerScope() scope: CustomerScope
  ): Promise<UnreadNotificationsCountInput> {
    return this.notifications.unreadCount(inboxOf(session, scope));
  }

  @ZodResponse({
    description:
      "The deliveries the signed-in user has unread notifications about",
    status: HttpStatus.OK,
    type: UnreadNotificationsByDeliveryDto,
  })
  @Get("unread-by-delivery")
  unreadByDelivery(
    @Session() session: AppSession,
    @ActiveCustomerScope() scope: CustomerScope
  ): Promise<UnreadNotificationsByDeliveryInput> {
    return this.notifications.unreadByDelivery(inboxOf(session, scope));
  }

  @ApiErrors(HttpStatus.NOT_FOUND)
  @HttpCode(HttpStatus.NO_CONTENT)
  // Personal read state and preferences, not organization data.
  @AllowedWhileDeletionScheduled()
  @Post(":id/read")
  async markRead(
    @Param("id", ParseUUIDPipe) id: string,
    @Session() session: AppSession,
    @ActiveCustomerScope() scope: CustomerScope
  ): Promise<void> {
    await this.notifications.markRead(inboxOf(session, scope), id);
  }

  @HttpCode(HttpStatus.NO_CONTENT)
  // Personal read state and preferences, not organization data.
  @AllowedWhileDeletionScheduled()
  @Post("read-all")
  async markAllRead(
    @Query() query: MarkNotificationsReadQueryDto,
    @Session() session: AppSession,
    @ActiveCustomerScope() scope: CustomerScope
  ): Promise<void> {
    await this.notifications.markAllRead(
      inboxOf(session, scope),
      query.deliveryId
    );
  }
}
