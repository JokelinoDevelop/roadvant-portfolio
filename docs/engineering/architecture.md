# Roadvant architecture

Roadvant keeps dispatch, permissions and tracking in one modular NestJS backend. A single database transaction can cover a load, its driver request and its activity history. Workers handle tasks that can finish later, such as sending invitations.

```mermaid
flowchart LR
  Web["Broker web app<br/>TanStack Start"] -->|Typed HTTP client| API[NestJS API]
  Mobile["Driver app<br/>Expo"] -->|Typed HTTP client| API
  Mobile <--> SQLite[(SQLite)]
  API --> DB[(PostgreSQL + PostGIS)]
  API --> Store[Object storage]
  DB -->|Committed outbox messages| Relay[Outbox relay]
  Relay --> Jobs[BullMQ on Redis]
  Jobs --> Workers[Job processors]
  Workers --> DB
  Workers --> Mail[Email]
```

The [Astro site](../../apps/marketing/README.md) builds separately and links visitors to the broker app. The diagram focuses on the path from dispatch to notification.

## When a dispatcher sends an invitation

A roster driver can receive a direct assignment. For an invitation by email, the [request service](../../apps/api/src/deliveries/driver-requests/broker-driver-requests.service.ts) coordinates the following steps.

```mermaid
sequenceDiagram
  participant Web as Dispatcher
  participant API as Request service
  participant DB as PostgreSQL
  participant Relay as Outbox relay
  participant Queue as Email queue
  Web->>API: Request a driver for a load
  API->>DB: Lock the delivery in a transaction
  API->>DB: Check eligibility and existing requests
  alt Request accepted
    API->>DB: Save request, dispatch record, activity and outbox message
    API->>DB: Commit
    API-->>Web: Return request status
    Relay->>DB: Read committed message
    Relay->>Queue: Enqueue invitation
  else Conflicting request
    API->>DB: Roll back
    API-->>Web: Return error
  end
```

Sending email inside the transaction would keep the delivery locked during a network call. Sending it immediately after commit would leave a gap if the process stopped between operations. The [outbox writer](../../apps/api/src/core/outbox/outbox-writer.service.ts) stores the intent in the same transaction. This makes delivery asynchronous. A queued invitation can still fail, and handlers must tolerate retries. The [delivery guide](../../apps/api/src/deliveries/README.md) describes the domain rules.

## Boundaries worth reviewing

- **Client contracts.** NestJS exposes Zod response schemas through OpenAPI. The [client package](../../packages/api-client) generates a typed SDK for both apps. Contract changes require `pnpm generate:api-client` and a review of the generated diff. The [web adapter](../../apps/web/src/lib/api-client.ts) reads cookies per request during server rendering and skips them for public calls. Keeping that code in the web app keeps server-only imports out of Expo.
- **Access to customer data.** A broker may have access to only some customers in an organization. The [customer scope module](../../apps/api/src/teams/customer-scope) centralizes the rules. Its [coverage test](../../apps/api/src/teams/customer-scope/customer-scope.coverage.test.ts) helps catch omissions when the API grows.
- **Intermittent connectivity.** The [driver sync loop](../../apps/mobile/src/features/driver/tracking/tracking-sync.ts) sends pending tracking stops before uploading batches of up to 500 location points. A driver can end a session without waiting for a long backlog. Local persistence adds a second responsibility. If the signed-in account changes during a run, sync must stop before it can send another driver's data. See the [failure cases](../../apps/mobile/src/features/driver/tracking/tracking-sync.test.ts).
