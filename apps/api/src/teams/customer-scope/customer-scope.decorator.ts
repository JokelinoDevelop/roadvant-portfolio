import {
  applyDecorators,
  createParamDecorator,
  SetMetadata,
  UseGuards,
} from "@nestjs/common";
import type { ExecutionContext } from "@nestjs/common";

import type { CustomerScope } from "./customer-scope";
import { CustomerScopeGuard } from "./customer-scope.guard";
import {
  CUSTOMER_SCOPE_METADATA,
  CUSTOMER_SCOPE_REQUEST_KEY,
} from "./customer-scope.metadata";
import type {
  CustomerScopeMetadata,
  ScopedRequest,
} from "./customer-scope.metadata";

/**
 * The delivery in the route parameter must be inside the viewer's customer
 * scope; otherwise the route is a 404, like another organization's delivery.
 */
export function RequireDeliveryInScope(param: "id" | "deliveryId") {
  return applyDecorators(
    SetMetadata(CUSTOMER_SCOPE_METADATA, {
      record: { kind: "delivery", param },
    } satisfies CustomerScopeMetadata),
    UseGuards(CustomerScopeGuard)
  );
}

/** {@link RequireDeliveryInScope} for a customer in the route parameter. */
export function RequireCustomerInScope(param: "id" | "customerId") {
  return applyDecorators(
    SetMetadata(CUSTOMER_SCOPE_METADATA, {
      record: { kind: "customer", param },
    } satisfies CustomerScopeMetadata),
    UseGuards(CustomerScopeGuard)
  );
}

/** Resolves the scope for a list or aggregate route without checking a record. */
export function WithCustomerScope() {
  return applyDecorators(
    SetMetadata(CUSTOMER_SCOPE_METADATA, {
      record: null,
    } satisfies CustomerScopeMetadata),
    UseGuards(CustomerScopeGuard)
  );
}

/**
 * The scope the guard resolved for this request. Requires one of the scope
 * decorators on the handler or controller.
 */
export const ActiveCustomerScope = createParamDecorator(
  (_data: undefined, context: ExecutionContext): CustomerScope => {
    const scope = context.switchToHttp().getRequest<ScopedRequest>()[
      CUSTOMER_SCOPE_REQUEST_KEY
    ];

    if (!scope) {
      throw new Error(
        "ActiveCustomerScope used without a customer scope decorator"
      );
    }

    return scope;
  }
);
