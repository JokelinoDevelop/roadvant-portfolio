import {
  Body,
  Controller,
  Get,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from "@nestjs/common";
import { Session } from "@thallesp/nestjs-better-auth";
import { ZodResponse } from "nestjs-zod";

import type { AppSession } from "@/auth/auth.config";
import { RequireOrganizationPermissions } from "@/auth/permissions.decorator";
import { ApiErrors } from "@/common/decorators/api-errors.decorator";
import { requireActiveOrganizationId } from "@/organizations/organization-session";
import { RequireCustomerInScope } from "@/teams/customer-scope/customer-scope.decorator";

import { CustomerContactsService } from "./customer-contacts.service";
import {
  CreateCustomerContactDto,
  CustomerContactListQueryDto,
  CustomerContactListResponseDto,
  CustomerContactResponseDto,
  UpdateCustomerContactDto,
} from "./dto/customer-contact.dto";
import type {
  CustomerContactListResponseInput,
  CustomerContactResponseInput,
} from "./dto/customer-contact.dto";

@ApiErrors(
  HttpStatus.BAD_REQUEST,
  HttpStatus.UNAUTHORIZED,
  HttpStatus.FORBIDDEN,
  HttpStatus.NOT_FOUND,
  HttpStatus.INTERNAL_SERVER_ERROR
)
@RequireCustomerInScope("customerId")
@Controller("customers/:customerId/contacts")
export class CustomerContactsController {
  constructor(private readonly contacts: CustomerContactsService) {}

  @RequireOrganizationPermissions({ customer: ["read"] })
  @Get()
  @ZodResponse({ status: HttpStatus.OK, type: CustomerContactListResponseDto })
  list(
    @Param("customerId", ParseUUIDPipe) customerId: string,
    @Query() query: CustomerContactListQueryDto,
    @Session() session: AppSession
  ): Promise<CustomerContactListResponseInput> {
    return this.contacts.list(
      contactScope(session, customerId),
      query.includeArchived
    );
  }

  @RequireOrganizationPermissions({ customer: ["manage"] })
  @Post()
  @ApiErrors(HttpStatus.CONFLICT)
  @ZodResponse({
    status: HttpStatus.CREATED,
    type: CustomerContactResponseDto,
  })
  create(
    @Param("customerId", ParseUUIDPipe) customerId: string,
    @Body() body: CreateCustomerContactDto,
    @Session() session: AppSession
  ): Promise<CustomerContactResponseInput> {
    return this.contacts.create(contactScope(session, customerId), body);
  }

  @RequireOrganizationPermissions({ customer: ["manage"] })
  @Patch(":contactId")
  @ApiErrors(HttpStatus.CONFLICT)
  @ZodResponse({ status: HttpStatus.OK, type: CustomerContactResponseDto })
  update(
    @Param("customerId", ParseUUIDPipe) customerId: string,
    @Param("contactId", ParseUUIDPipe) contactId: string,
    @Body() body: UpdateCustomerContactDto,
    @Session() session: AppSession
  ): Promise<CustomerContactResponseInput> {
    return this.contacts.update(
      contactScope(session, customerId),
      contactId,
      body
    );
  }

  @RequireOrganizationPermissions({ customer: ["manage"] })
  @Post(":contactId/archive")
  @ZodResponse({ status: HttpStatus.OK, type: CustomerContactResponseDto })
  archive(
    @Param("customerId", ParseUUIDPipe) customerId: string,
    @Param("contactId", ParseUUIDPipe) contactId: string,
    @Session() session: AppSession
  ): Promise<CustomerContactResponseInput> {
    return this.contacts.archive(contactScope(session, customerId), contactId);
  }

  @RequireOrganizationPermissions({ customer: ["manage"] })
  @Post(":contactId/unarchive")
  @ApiErrors(HttpStatus.CONFLICT)
  @ZodResponse({ status: HttpStatus.OK, type: CustomerContactResponseDto })
  unarchive(
    @Param("customerId", ParseUUIDPipe) customerId: string,
    @Param("contactId", ParseUUIDPipe) contactId: string,
    @Session() session: AppSession
  ): Promise<CustomerContactResponseInput> {
    return this.contacts.unarchive(
      contactScope(session, customerId),
      contactId
    );
  }
}

function contactScope(session: AppSession, customerId: string) {
  return { organizationId: requireActiveOrganizationId(session), customerId };
}
