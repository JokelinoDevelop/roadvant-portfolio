import type { CustomerScope } from "./customer-scope";

export const CUSTOMER_SCOPE_METADATA = "roadvant:customer-scope";

/** The record a route's path names, checked against the viewer's scope. */
export type ScopedRecord =
  | { kind: "delivery"; param: "id" | "deliveryId" }
  | { kind: "customer"; param: "id" | "customerId" };

/** What a handler or controller declares; `record: null` for list routes. */
export type CustomerScopeMetadata = { record: ScopedRecord | null };

/** Where the guard leaves the resolved scope on the request. */
export const CUSTOMER_SCOPE_REQUEST_KEY = "customerScope";

/** The request as the scope guard leaves it. */
export type ScopedRequest = {
  [CUSTOMER_SCOPE_REQUEST_KEY]?: CustomerScope;
};
