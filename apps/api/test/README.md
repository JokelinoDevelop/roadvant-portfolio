# API tests

Tests are grouped by the boundary they exercise:

| Location | Purpose | Command |
| --- | --- | --- |
| `src/**/*.test.ts` | Pure logic and service behavior with mocked collaborators | `pnpm --filter @roadvant/api test` |
| `test/integration/**/*.integration-test.ts` | Production repositories against real PostgreSQL | `pnpm --filter @roadvant/api test:integration` |
| `test/e2e/**/*.e2e-test.ts` | HTTP routes through the Nest app, with PostgreSQL and Redis | `pnpm --filter @roadvant/api test:e2e` |

Group integration and e2e files under their respective suites by the API feature/module they exercise, using the same module hierarchy in both suites (for example, `deliveries/stops/` and `customers/`). Keep database infrastructure tests under `integration/core/database/`. Name files for the behavior, such as `deliveries/stops/delivery-stops.e2e-test.ts`. Name individual cases for the observable result and condition. Every public controller route should have an HTTP test. Put detailed rule combinations in unit or integration tests unless the HTTP boundary is part of the risk.

Both database-backed suites use `test/global-setup.ts` and `test/setup-env.ts` to start shared PostgreSQL and Redis containers, push the schema, and inject connection settings. Integration tests exercise repositories directly; e2e tests also start the Nest app. Files run sequentially because they share the database. Keep the Nest app alive within an e2e file, but reset and seed state before each case that mutates data. Use `createAdminOrganization` or the delivery harness for common setup, and keep case-specific data in the case. Do not run concurrent Supertest workflows against the same in-process app.

Helpers under `test/helpers/` support multiple suites. Keep suite-specific helpers beside that suite: database harnesses in `test/integration/helpers/` and HTTP/app/auth helpers in `test/e2e/helpers/`. Shared fixtures live in `test/fixtures/`.

## Route coverage

| Controller | Routes | Main HTTP tests |
| --- | --- | --- |
| Health | `GET /health`, `/health/ready` | `e2e/core/health/health.e2e-test.ts` |
| Users | `GET /users`, `/users/analytics`, `/users/me/organizations`; `POST /users`; `PATCH /users/:id` | `e2e/users/users.e2e-test.ts` |
| Members | `GET /members` | `e2e/members/members.e2e-test.ts` |
| Organizations | `GET, POST /organizations`; `PATCH, DELETE /organizations/:id` | `e2e/organizations/organizations.e2e-test.ts` |
| Organization members | `GET /organizations/members`; `DELETE /organizations/members/:memberId` | `e2e/organizations/organization-members.e2e-test.ts` |
| Invitations | `GET, POST /organizations/invitations`; `POST /organizations/invitations/:id/resend`; `DELETE /organizations/invitations/:id` | `e2e/organizations/organization-invitations.e2e-test.ts` |
| Deliveries | `GET, POST /deliveries`; `GET, PATCH /deliveries/:id`; stops, requests, milestones, complete, cancel, activity | `e2e/deliveries/delivery/`, `e2e/deliveries/stops/`, `e2e/deliveries/activity/` |
| Accessorials | `GET /deliveries/:deliveryId/accessorials`; approve, waive, adjust, bill, mark-paid; `GET, PUT /accessorial-settings` | `e2e/deliveries/accessorials/` |
| Customers | `GET, POST /customers`; `GET, PATCH /customers/:id`; archive, unarchive, performance; locations and contacts | `e2e/customers/customers.e2e-test.ts`, `e2e/customers/customer-locations-contacts.e2e-test.ts`, `e2e/customers/customer-performance.e2e-test.ts` |
| Carriers | `GET, POST /carriers`; `GET, PATCH /carriers/:id`; block, unblock, archive, unarchive, performance; carrier drivers | `e2e/carriers/carriers.e2e-test.ts` |
| Delivery carrier | carrier assignment rules, carrier pay visibility; `PUT /driver/deliveries/:requestId/equipment` | `e2e/deliveries/delivery/delivery-carrier.e2e-test.ts` |
| Delivery documents | `GET, POST /deliveries/:deliveryId/documents`; finalize, download URL, `PATCH`, `DELETE` | `e2e/deliveries/documents/broker-documents.e2e-test.ts` |
| Driver documents | `GET /driver/deliveries/:requestId/documents`, download URL | `e2e/deliveries/documents/driver-documents.e2e-test.ts` |
| Stops from customer locations | `customerLocationId` on create, stop plan and stop operations | `e2e/deliveries/stops/stop-customer-locations.e2e-test.ts` |
| Delivery chat | `GET, POST /deliveries/:deliveryId/messages`, read, unread; `GET, POST /driver/deliveries/:requestId/messages`, read, unread | `e2e/deliveries/messages/delivery-messages.e2e-test.ts` |
| Duplicate delivery | `POST /deliveries/:id/duplicate` | `e2e/deliveries/delivery/delivery-duplicate.e2e-test.ts` |
| Tracking history | `GET /deliveries/:deliveryId/tracking-sessions`, `/deliveries/:deliveryId/tracking-points` | `e2e/deliveries/tracking/tracking-history.e2e-test.ts` |
| Driver requests | `GET /driver/requests`, `GET /driver/requests/:id`, accept, decline | `e2e/deliveries/driver-requests/` |
| Driver push tokens | `PUT /driver/push-tokens` | `e2e/driver/driver-push-tokens.e2e-test.ts` |
| Notification preferences | `GET, PUT /notification-preferences` | `e2e/notifications/notification-preferences.e2e-test.ts` |
| Notifications | `GET /notifications`, `/notifications/unread-count`; `POST /notifications/:id/read`, `/notifications/read-all` | `e2e/notifications/notifications.e2e-test.ts` |
| Teams | `GET, POST /teams`; `GET, PATCH, DELETE /teams/:id`; members and customers; `GET /teams/access`, `/teams/activity`; `PUT /organizations/members/:userId/customer-access`; `PUT /customers/:id/teams` | `e2e/teams/teams.e2e-test.ts`, `e2e/teams/team-invitations.e2e-test.ts` |
| Customer scope | Every delivery and customer route for a member set to Team customers | `e2e/teams/team-isolation.e2e-test.ts` |

The paths above omit the shared `/api/v1` prefix except for health, which uses `/api`.
