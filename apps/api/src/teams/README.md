# Teams and customer access

Roles decide what a member can do. **Customer access** decides which customers, and everything under them, a member sees. Product rules: [FEATURES.md §2](../../../../docs/FEATURES.md#2-actors--roles).

## The rule

A member sees every customer when their role is `owner` or `manager`, or their stored access (`member_customer_access`) is `all`. Otherwise (`teams`, or no row) they see a customer only when a team they are on (`team_members`) has it (`team_customers`). A delivery, and everything under it, is visible when its customer is.

- No access row means `teams`: a member added any way other than an invitation sees nothing until placed. Invitations store the access to grant (`invitation_customer_access`), applied on acceptance by Better Auth's `afterAcceptInvitation` hook (`invitation-grants/`). A failed hook is logged and leaves the member restricted.
- Being on a team never narrows an `all` member. Removing someone from their last team never widens a `teams` member.
- The scope is resolved per request (`CustomerScopeService.resolve`), never cached, so access and team changes apply on the member's next request.

## The SQL fragments (`customer-scope/customer-scope.sql.ts`)

| Fragment | Use |
| --- | --- |
| `customerInScope(scope, customerIdColumn)` | Filter a customer id column (`customers.id`, `deliveries.customer_id`). `undefined` for an unrestricted scope, so `and(...)` drops it. |
| `deliveryInScope(scope, deliveryIdColumn)` | Filter a table that holds a delivery id and no customer (notifications, accessorials). |
| `memberCanSeeCustomer(membersTable, customerId)` | The set-based form, per member, for choosing notification recipients. |
| `memberSeesAllCustomers(membersTable)` | Whether a member is unrestricted. |

Each fragment aliases its own tables, so it can sit inside a query that already reads `team_members`, `deliveries` or `member_customer_access`. The integration truth table (`test/integration/teams/customer-scope.integration-test.ts`) proves the per-viewer and per-recipient forms agree for every role, access and placement.

## Scoping a new route or query

- **A route that names a delivery or a customer** in its path: `@RequireDeliveryInScope("id" | "deliveryId")` or `@RequireCustomerInScope("id" | "customerId")` on the handler, or on the controller when every route has the parameter. The guard answers `DeliveryNotFoundException` or `CustomerNotFoundException` outside the scope, exactly like another organization's record. A child row (stop, document, message) must also be looked up by the route's delivery id, so a visible delivery cannot be paired with a hidden child.
- **A list, count or aggregate**: `@WithCustomerScope()` and an `@ActiveCustomerScope() scope: CustomerScope` parameter, passed to the repository, which adds `customerInScope(scope, …)` to its `where`.
- **A booking** (create, update or duplicate a delivery): `CustomersService.lockCustomerAndValidateForDelivery` takes the scope, so a delivery can only go to a customer the actor sees.
- `customer-scope.coverage.test.ts` loads every controller and fails when a route under `deliveries` or `customers` has no scope, or checks a different parameter than its path names. A deliberate exception goes in its `UNSCOPED` list with the reason.

## Unscoped on purpose

Driver routes (`src/driver/`, a driver sees a load once they accept it), the public tracking link (token access), background and system work (attention scans, geofencing, approach alerts, retention, request and cancellation email, routing, geocoding), delivery locks, push (drivers only), notification preferences, carriers, roster drivers and zones (organization-wide records), the organization export (owners) and organization deletion.

Roster driver availability keeps a driver's status for everyone, because a wrong "free" would be dangerous, but nulls the load's id and number outside the scope (`availabilityColumns`).

## Audit

Every team and access change appends a `team_activity_events` row in the same transaction (`activity/`). Events carry the names they need, so they read after the team, member or customer is gone. `GET /teams/activity` lists them for owners and managers.

## Real-time

Nothing is pushed to the web today; every read is polled and filtered on the server, so a member who loses access loses the data at the next poll. A future stream (SSE or WebSocket) must authorize its subscription with the same scope and re-check it when team membership or access changes.
