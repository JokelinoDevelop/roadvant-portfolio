import { Injectable } from "@nestjs/common";
import type { CanActivate, ExecutionContext } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { z } from "zod";

import { CustomerNotFoundException } from "@/customers/customer.exceptions";
import { DeliveryNotFoundException } from "@/deliveries/delivery/delivery.exceptions";

import {
  CUSTOMER_SCOPE_METADATA,
  CUSTOMER_SCOPE_REQUEST_KEY,
} from "./customer-scope.metadata";
import type {
  CustomerScopeMetadata,
  ScopedRequest,
} from "./customer-scope.metadata";
import { CustomerScopeService } from "./customer-scope.service";

/** The part of the request the session guard and router filled in. */
const requestSchema = z.object({
  params: z.record(z.string(), z.string()).default({}),
  session: z.object({
    user: z.object({ id: z.string() }),
    session: z.object({ activeOrganizationId: z.string().nullish() }),
  }),
});

const uuidSchema = z.uuid();

/**
 * Resolves the viewer's customer scope, stores it on the request for
 * `@ActiveCustomerScope()`, and, when the route names a delivery or customer,
 * answers 404 for one outside the scope. Runs after the permission check, so a
 * missing permission stays a 403.
 */
@Injectable()
export class CustomerScopeGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly scopes: CustomerScopeService
  ) {}

  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<ScopedRequest>();

    const { params, session } = requestSchema.parse(request);

    const organizationId = session.session.activeOrganizationId;

    if (!organizationId) {
      // `RequireOrganizationPermissions` answers this case; nothing to scope.
      return true;
    }

    const scope = await this.scopes.resolve(organizationId, session.user.id);

    request[CUSTOMER_SCOPE_REQUEST_KEY] = scope;

    const metadata = this.reflector.getAllAndOverride<
      CustomerScopeMetadata | undefined
    >(CUSTOMER_SCOPE_METADATA, [context.getHandler(), context.getClass()]);

    const record = metadata?.record;

    if (!record || scope.kind === "all") {
      return true;
    }

    const recordId = params[record.param];

    if (recordId === undefined) {
      throw new Error(
        `Customer scope names route parameter "${record.param}", which the route lacks`
      );
    }

    // A malformed id is the validation pipe's 400, not a scope decision.
    if (!uuidSchema.safeParse(recordId).success) {
      return true;
    }

    if (record.kind === "delivery") {
      if (
        !(await this.scopes.isDeliveryVisible(scope, organizationId, recordId))
      ) {
        throw new DeliveryNotFoundException();
      }

      return true;
    }

    if (
      !(await this.scopes.isCustomerVisible(scope, organizationId, recordId))
    ) {
      throw new CustomerNotFoundException();
    }

    return true;
  }
}
