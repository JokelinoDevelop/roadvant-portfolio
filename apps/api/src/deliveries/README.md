# Deliveries module

This module manages a freight load from planning through driver assignment and completion. Organization users (brokers or dispatchers with the required permissions) manage the load and its stops. Drivers receive assignment requests and can accept or decline them.

## Main concepts

- **Delivery:** an organization-owned load with a load number, a required customer, an optional [carrier](../carriers/README.md) or [roster driver](../roster-drivers/README.md), optional customer and carrier references, notes, rates, truck and trailer numbers, and a lifecycle status. The load number is unique within its organization.
- **Stop:** an ordered pickup or drop-off location, with an address, time zone, optional appointment window, instructions, actual arrival/departure times, and optionally the [customer location](#customer-locations) it was planned from.
- **Driver request:** an assignment offered to an email address. Its state is `pending`, `accepted`, `declined`, or `revoked`.
- **Email dispatch:** a persisted attempt to notify the driver about a request. Its status is independent of the driver's decision.
- **Activity:** a timeline of driver request actions, email outcomes, stop milestone changes, document uploads and deletions, where a duplicated delivery came from, detention and lumper charge changes, and carrier, carrier rate and truck/trailer changes.
- **Document:** a file (rate confirmation, bill of lading, invoice, receipt, or other) a broker attaches to a delivery. See [Documents](#documents).
- **Message:** a text message on the delivery's chat thread between the broker's team and its driver. See [Chat](#chat).

## Typical workflow

1. Select an active organization customer and create a delivery. It starts as `draft`; stops can be omitted or incomplete.
2. Add an ordered stop plan with pickup and drop-off locations.
3. Give the load a driver. One of the organization's own (roster) drivers is assigned outright: the request is `accepted` from the start and the delivery becomes `active`. Anyone else (a carrier's driver, an email) is sent a driver request and the delivery becomes `awaiting_driver`.
4. A requested driver signs in and accepts or declines. Acceptance changes the delivery to `active`; declining leaves it `awaiting_driver`. An assigned driver has nothing to accept: the load is among theirs, also when their account is created later (it is claimed by their verified email the first time they list their loads or requests).
5. Organization users record actual arrival and departure times at the stops.
6. Once all current stops have departure timestamps, an organization user explicitly completes the delivery.

For example: a broker creates load `LOAD-1042`, adds a warehouse pickup and a customer drop-off, and requests a driver by email. After the driver accepts, the broker records progress at both locations and marks the load completed.

## Delivery lifecycle

```mermaid
stateDiagram-v2
    [*] --> draft: Create
    draft --> awaiting_driver: Send driver request
    draft --> active: Assign an own driver
    awaiting_driver --> active: Driver accepts, or assign an own driver
    awaiting_driver --> awaiting_driver: Decline, revoke, or send another request
    active --> awaiting_driver: Revoke or request another driver
    awaiting_driver --> completed: All current stops departed + complete action
    active --> completed: All current stops departed + complete action
    draft --> cancelled: Cancel
    awaiting_driver --> cancelled: Cancel
    active --> cancelled: Cancel
```

- Sending requires at least one pickup and one drop-off. Every stop needs a location name, street, city, and country. If both appointment bounds are set, the end must be after the start.
- Only one `pending` or `accepted` request may exist per delivery. Sending to a different email revokes the previous active request; sending again to the same email while its request is active is rejected, unless it is an own driver being assigned over their still-pending offer.
- A `draft` is an open load without a driver. The list's `ongoing` and `unassigned` views include it; nothing presents it as a separate kind of load.
- Completion is allowed from `awaiting_driver` or `active`. It requires at least one pickup, one drop-off, and a departure timestamp on every current stop. Driver acceptance is therefore not a prerequisite for completion.
- Completing revokes a pending request. Cancelling revokes any active request.
- `completed` and `cancelled` are terminal: details, stops, and milestones cannot be edited, and new driver requests cannot be sent.

## Available delivery actions

Delivery details include `allowedActions`, an actor-filtered snapshot computed when the response is created. The wire values stay stable and in this order: `edit`, `replace_stops`, `cancel`, `send_request`, `revoke_request`, `retry_email`, `complete`, and `record_stop_progress`.

For action discovery, `DeliveryPolicy.availableActions` composes the named state rules against a complete read snapshot of the delivery, current stops, active request, and latest email dispatch. It keeps only the eligible actions the member's role allows, from one role lookup per response (`delivery-action-permissions.ts`): `edit`, `replace_stops`, `complete` and `record_stop_progress` need `delivery:update`, `cancel` needs `delivery:cancel`, and the request actions need `delivery:assign`.

The `record_stop_progress` action is available in `awaiting_driver` and `active` states, regardless of stop count. Discovery and the locked milestone write share `canRecordStopProgress`. The action list is a point-in-time UI hint, not an authorization token. A client may hold a stale response, so each write endpoint keeps its permission guard and checks current state before changing data. Write checks need only the facts for that operation: for example, edit and stop-plan changes check delivery status, while completion checks status before reading current departures. Request identity, selected request IDs, stop ownership, submitted-plan validation, time zones, and milestone history constraints remain operation-specific checks. Driver accept/decline are outside the delivery action list.

## Milestones: planned time versus actual progress

A milestone records what actually happened at a stop:

- **Arrival (`arrivedAt`):** when the driver reached the location.
- **Departure (`departedAt`):** when the driver left the location.

An appointment window is the plan; milestones are actual timestamps. For example, a pickup can have an appointment of 09:00–10:00, arrival at 09:15, and departure at 10:20.

Milestones can be set or cleared only while the delivery is `awaiting_driver` or `active`. The current endpoints require organization `delivery:update` permission; driver endpoints currently expose viewing and assignment decisions, not milestone writes.

Rules and history:

- Departure cannot precede an existing arrival timestamp.
- Arrival cannot be later than an existing departure timestamp. To clear an arrival when departure exists, clear departure first.
- Departure can be recorded without an arrival; completion checks departures.
- Setting the same value again makes no change and creates no additional history.
- Each change retains the old value, new value, actor, and change time in `stop_milestone_history`, and writes an activity event. Corrections are flagged when a previous value or history exists.
- Each change also creates, recalculates or removes the stop's pending detention charge in the same transaction ([accessorials](./accessorials/README.md)).
- A stop with a current arrival or departure timestamp cannot be removed. If timestamps have been cleared but history remains, removal archives the stop so its history survives.

## Stopped en route

A truck that has stayed within 150 m of one place for 20 minutes or more, away from every stop and company zone of its delivery, is **stopped en route**. The geofence engine carries the stretch on the tracking session (`geofencing/stopped-en-route.ts`); list, detail and the board's live positions expose it as `stoppedEnRoute` (or `stoppedMinutes`) only while its latest point is under 15 minutes old, so a silent phone reads as unknown, never as stopped.

It is information, not an alarm: drivers take legally required 30-minute breaks and 10-hour rests, so stopped alone is no Needs attention reason and no notification. It is shown beside the next stop's ETA ("Stopped 40 min") and on the maps, and it joins the `late` and `running_late` chips and the running-late notification's sentence when both hold, where together they explain a delay.

## Delay notices

A **delay notice** (`customer-notices/`, table `delivery_customer_notices`) tells a customer's contacts that an active load will reach its next stop late, with the live ETA, or with the time the dispatcher expects the truck (`etaAt` in the request, used only while there is no live ETA).

- **Sending** (`POST /deliveries/:id/customer-notices`, `delivery:update`, idempotent): 1 to 5 recipients, an optional note, and whether each recipient gets a tracking link made for them (default yes; the link records the recipient, so the approach email reaches them too). It needs an active load with a next stop and a current ETA or a typed `etaAt` (409 otherwise) and refuses a second notice within 5 minutes (429).
- **Mail first, record after**: each recipient is mailed in turn, synchronously; the notice and a `customer_notice` activity event list only the addresses the server accepted. If none accepted, nothing is recorded and the call answers 502. The response names refused addresses.
- **Automatic** (`CustomerNoticesService.sendAutomatic`, called by the attention scan): where the organization switched delay emails on (`organizations.delay_emails_enabled`, off by default), a load newly projected late at a stop mails that stop's kind of customer contacts (shipping for a pickup, receiving for a drop-off) once per stop, with the load's newest tracking link when it has one. No such contact, no mail. It never throws; a refused send is retried after a pause.
- **Reading**: the detail's `lastCustomerNotice` (when, which stop, the ETA given, to whom) lets the page say whether the customer knows about the current delay.

## Driver check-ins

A **check-in** (`check-ins/`, table `delivery_check_ins`) asks the driver of an active load "where are you?" when the location data cannot answer. The escalation for a late or silent load is: what the location stream shows (stopped, arrived), then a check-in, then telling the dispatcher to call.

- **Asking**: a member with `delivery:update` (`POST /deliveries/:id/check-ins`), or the attention scan for a `running_late` or `no_location` load. Both need an active load whose driver started it, and one open check-in per delivery at a time (a partial unique index). The scan asks at most once an hour per load, and not while an answer from the last hour stands (`check-in.rules.ts`). Asking writes the check-in, a `check_in` activity entry and the driver's `driver_check_in_requested` push, which carries no action buttons.
- **Answering**: the driver's app (`GET /driver/deliveries/:requestId/check-in`, `POST …/check-ins/:id/answer`) offers the answers only while the phone is stationary. An answer is a replayable command (`executeOrReplay`), so a retry records once; it writes the answer, an activity entry and the organization's `check_in_answered` notification, and posts a note to the delivery's chat as an ordinary driver message. Another driver's check-in is a 404; an answered, expired or voided one is a 409.
- **Ending**: unanswered after 10 minutes, the scan marks it `expired` and tells the organization once (`check_in_unanswered`, emailed by default). One that no longer asks the current driver of an active load (completed, cancelled, released, reassigned) is `voided`, by the scan or before asking again, so lifecycle changes need not know about check-ins; readers hide it at once.
- List rows and the detail carry the latest check-in, so the web shows it without another request, and a fresh answer joins the late and silent chips.

## Stop plan changes

`PUT /deliveries/:id/stops` replaces the current ordered plan. Existing stop IDs must belong to that delivery; omit an ID to introduce a new stop. Array order determines stop position.

Individual endpoints also append, partially update, remove, or move a stop up or down. They share the same plan-change logic, which reads and transforms the current plan after locking the delivery. Plans are limited to 100 stops.

The service validates duplicate IDs, time zones, and appointment ranges. While there is an active driver request, submitted stops must retain complete location details. Stops with current milestone timestamps are protected from removal. Removed stops with history are archived; removed stops without history are deleted.

## Driver identity and access

Organization endpoints use the active organization from the authenticated session. Reading deliveries and activity requires `delivery:read`. Creating and duplicating need `delivery:create`, edits, stops, milestones, completion and tracking links `delivery:update`, driver requests `delivery:assign`, and cancelling `delivery:cancel`. A create or update that sends `rateCents` or `carrierRateCents` also needs `rate:update`, or it is refused (403). Changing the carrier clears the carrier rate unless the same update sends one.

Driver endpoints use the signed-in user and verified email rather than the active organization. Pending requests are accessible through a matching verified email; accepted requests can also be associated with the user who accepted them. Accepting or declining requires a verified email matching the request and a request that is still pending on an `awaiting_driver` delivery. A request ID or email link alone does not grant access.

## Email delivery

Driver request state and email dispatch status answer different questions:

- Request state: has the driver accepted, declined, or been revoked?
- Dispatch status: is notification `queued`, `sending`, `sent`, `failed`, or `suppressed`?

Sending persists the request, a queued dispatch, activity events, the delivery status and a `request-email.queued` outbox message in a transaction. After commit, the outbox relay hands the message to `RequestEmailOutboxHandler`, which enqueues the BullMQ job (retried by the relay until Redis accepts it). The worker claims the dispatch, checks that the request is still pending and the delivery is not terminal, then sends the email and records the outcome.

Jobs have three attempts with exponential backoff starting at 30 seconds. The worker uses a five-minute claim lease. A reconciler runs at startup and every minute to enqueue queueable dispatches; since the outbox covers a missed enqueue, it remains for dispatches stuck in `sending` after their claim expired and for jobs lost from Redis. Obsolete notifications can be suppressed. A manual retry creates a new dispatch and requires a pending active request whose latest dispatch failed.

Configuration:

- `DRIVER_REQUEST_URL_BASE` (required) is the driver-app deep link the request id is appended to, e.g. `roadvant://requests/`.
- `REDIS_HOST`, `REDIS_PORT`, and `REDIS_PASSWORD` configure the queue connection.

## Code map and request flow

The module is wired in [deliveries.module.ts](./deliveries.module.ts), which imports one sub-module per folder and registers only the workflows that span several of them.

### Module map

| Module | Folder | Holds | Imports (deliveries sub-modules) |
| --- | --- | --- | --- |
| `DeliveryCoreModule` | `delivery/` | Delivery, delivery read and lock repositories, `DeliveryTransactionsService`, `DeliveryPolicy`, and `DriverRequestsRepository` (file in `driver-requests/`) | none |
| `ActivityModule` | `activity/` | Timeline reads and endpoint; re-exports `ActivityWriterModule` | core |
| `StopsModule` | `stops/` | Stop plans, stop locations, milestones, and stop warnings (files in `geofencing/`) | core |
| `GeofencingModule` | `geofencing/` | Stop and zone visits, evaluation queue, processor and reconciler, lag check | core, stops, distance |
| `DistanceModule` | `routing/` | Driving and remaining distance, and the route corridor repository (file in `geofencing/`) | approach |
| `ApproachModule` | `approach/` | Approach alerts and emails | none |
| `StopGeocodingModule` | `geocoding/` | Stop geocoding repository, service and scheduler | geofencing, distance |
| `TrackingModule` | `tracking/` | Sessions, points, commands, closure, wake, history, trip summary, retention | core, geofencing, distance |
| `RequestEmailsModule` | `email/` | Request and cancellation emails | none |
| `DeliveryDriverRequestsModule` | `driver-requests/` | Driver decisions and request revocation | core, request emails, tracking |
| `CheckInsModule` | `check-ins/` | Check-ins and their endpoint | core, tracking |
| `TrackingLinksModule` | `tracking-links/` | Tracking links and public tracking; exports `TrackingLinksService` for delay notices | none |
| `CustomerNoticesModule` | `customer-notices/` | The delay notice repository; `CustomerNoticesService` is a workflow in `DeliveriesModule` (it reads the live ETA and makes tracking links) | none |
| `DeliveriesModule` | root | Workflows: `DeliveriesService`, carrier, roster driver, duplication, queries and responses, `BrokerDriverRequestsService`, `DriverProgressService`, `DriverEquipmentService`, and `DeliveriesController`, `StopsController`, `BrokerDriverRequestsController` | all of the above |

`AccessorialsModule`, `DeliveryDocumentsModule`, `DeliveryMessagesModule`, `ProofModule`, `RoutingModule` and `TripSummaryRepositoryModule` predate this map and keep their wiring. A sub-module exports only what another module injects, and a provider is registered in exactly one module.

### Adding to the map

- Register a provider in its folder's module. When two sub-modules would import each other: if the edge is one or two repository queries, give the consumer its own small repository; if both sides need a provider with no other dependencies, register it in `DeliveryCoreModule` (the file stays where it is); if the service orchestrates several sub-domains, it is a workflow and goes in `DeliveriesModule`. Never use `forwardRef`; merge the two sub-modules if nothing else fits.
- A repository is private to its folder (lint rule `no-restricted-imports` in `oxlint.config.ts`). The repositories registered in `DeliveryCoreModule` and `ActivityWriterRepository` are shared; the remaining exceptions are listed, with their reason, in the lint config.

- [delivery/](./delivery/): delivery reads/writes, lifecycle rules, DTOs, and readiness policy. `DeliveryQueriesService` assembles list/detail snapshots using `DeliveriesReadRepository`; `DeliveriesService` handles write workflows using `DeliveriesRepository` and returns the delivery ID.
- [stops/](./stops/): stop plan replacement, normalization, validation, customer location references, milestone updates, and milestone history.
- [geocoding/](./geocoding/): stops as a target of the shared geocoding queue (`core/geocoding/`, processed by `src/geocoding/`).
- [driver-requests/](./driver-requests/): broker assignment operations, driver inbox, decisions, and request revocation.
- [email/](./email/): dispatch persistence, queue, worker, outcomes, and reconciliation.
- [activity/](./activity/): typed events, event writing, and paginated timeline reads.
- [accessorials/](./accessorials/README.md): detention calculated from stop taps, lumper charges from driver receipts, broker review, and organization defaults.
- [documents/](./documents/): broker document uploads and management, driver reads, and the cleanup job.
- [messages/](./messages/): the delivery chat thread, read markers and unread counts.
- [Database schema](../core/database/schemas/delivery.table.ts): deliveries, stops, requests, dispatches, and milestone history.
- [Activity schema](../core/database/schemas/delivery-activity.table.ts): persisted delivery timeline events.

A normal HTTP operation follows this path:

```text
Controller: session / permission checks and Zod request/response DTOs
    → Service: business rules and transaction boundaries
        → Repository: Drizzle queries through TransactionHost
            → PostgreSQL: persisted state and constraints
```

Ordinary multi-step writes use `@Transactional()` and lock the delivery row before changing related state. Assignment and tracking lifecycle writes use `DeliveryTransactionsService.withLockedDelivery` as the outermost boundary: it locks affected drivers in order, then the delivery, assignments, and sessions, and retries after rolling back if the affected drivers changed. This explicit transaction is required so retries release all locks; do not nest it inside `@Transactional()`. Delivery, stop-plan, and milestone commands return the delivery ID without loading dispatcher details. `DeliveryDetailResponseService.afterWrite` checks response permissions before ordinary writes. Its `complete` and `cancel` methods own broker lifecycle orchestration, so controllers never call transaction-internal commands. Both paths load the response through `DeliveryQueriesService` within the write transaction; `withAllowedActions` filters eligible actions using the caller’s management permission. The delivery lock stays held through response assembly, and a failed response read rolls back the write. Driver decisions recheck request state after acquiring the lock. Database constraints additionally enforce organization/load-number uniqueness, one active request per delivery, current stop position uniqueness, and timestamp ordering.

Delivery details include `currentRequest`, `nextStop` (the first current stop without a departure), and the actor-filtered `allowedActions` snapshot described above.

## HTTP entry points

Organization operations:

- `GET /deliveries` — paginated list by `view` (`ongoing`, `attention`, `snoozed`, `today`, `unassigned`, `closeout` for delivered loads still missing proof or with a charge to review, `history`), ordered by `sortBy` (`urgency`: what needs attention first in the Needs attention rules' own ranking, then the soonest next stop; `nextAppointment`; `updatedAt`). The meta carries `attentionCount`, `snoozedCount` and `closeOutCount`. With optional search (load number, customer name, customer reference, a current stop's location name or city, roster driver name, truck or trailer number, driver request email), status, customer, carrier and roster driver filters.
- `GET /deliveries/board-summary` — the dispatch board's headline figures within the member's customer scope: open loads by stage (booked, dispatched, at pickup, in transit), today's pickups and drops scheduled and done, on site and late with the longest wait, at risk (the Needs attention rules `running_late` and `no_driver`), and loads delivered today. Days follow the organization's time zone.
- `GET /deliveries/schedule?from&to` — the loads on the road within a range of days (first to last stop) with who runs each (`driver`, `outside` or `unassigned`) and whether it is late, plus `drivers`: every current roster driver by name, and an archived one only while a listed load is theirs. Customer scope applies.
- `POST, DELETE /deliveries/:id/attention/snooze` — set an open load aside in Needs attention until a time within a week, or bring it back (`delivery:update`). A snoozed load leaves the `attention` view and its count and is listed by the `snoozed` view.
- `POST /deliveries` — create a draft.
- `GET /deliveries/:id` — details, current stops/request, next stop, and actions.
- `PATCH /deliveries/:id` — update load details.
- `POST /deliveries/:id/complete` or `/cancel` — lifecycle actions.
- `POST /deliveries/:id/duplicate` — start a new draft from a delivery; see [Duplicating a delivery](#duplicating-a-delivery).
- `GET, POST /deliveries/:deliveryId/documents`, `POST .../:documentId/finalize`, `GET .../:documentId/download-url`, `PATCH, DELETE .../:documentId` — documents.
- `GET /deliveries/:deliveryId/documents/archive` — one streamed ZIP of the uploaded documents (`documents/`) and the driver's uploaded proof photos (`proof/<stop>/`), names made unique; 409 when there is nothing yet. Needs `delivery:read`.
- `POST /deliveries/:id/customer-notices` — a delay notice; see [Delay notices](#delay-notices).
- `PUT /deliveries/:id/stops` — replace the stop plan.
- `POST /deliveries/:id/stops` — append a stop.
- `PATCH /deliveries/:id/stops/:stopId` — update supplied stop fields.
- `DELETE /deliveries/:id/stops/:stopId` — remove a stop.
- `POST /deliveries/:id/stops/:stopId/move` — move a stop up or down.
- `PUT /deliveries/:id/stops/:stopId/milestones/:type` — set/clear arrival or departure.
- `POST /deliveries/:id/requests` — request a driver by email, or assign a roster driver (`rosterDriverId`, or their email typed on a load without a carrier); the response's request is then `accepted`.
- `POST /deliveries/:id/requests/:requestId/revoke` or `/retry-email` — request actions.
- `GET /deliveries/:id/activity` — paginated activity timeline.
- `GET /deliveries/:deliveryId/accessorials`, `POST .../accessorials/:accessorialId/approve|waive|adjust|bill|mark-paid` — detention and lumper charges, receivable and payable; see [accessorials/README.md](./accessorials/README.md).
- `GET, POST /deliveries/:deliveryId/messages`, `POST .../messages/read`, `GET /deliveries/messages/unread` — chat; see [Chat](#chat).
- `POST|GET /deliveries/:id/tracking-links`, `DELETE /deliveries/:id/tracking-links/:linkId` — public tracking links; see [tracking-links/README.md](./tracking-links/README.md). The anonymous `GET /public/tracking/:token` is documented there too.

Driver operations:

- `GET /driver/requests` — paginated inbox.
- `GET /driver/requests/:requestId` — request details and current delivery stops.
- `POST /driver/requests/:requestId/accept` or `/decline` — assignment decisions.
- `PUT /driver/deliveries/:requestId/equipment` — truck and trailer numbers of the driver's accepted assignment.
- `GET /driver/deliveries/:requestId/documents`, `GET .../:documentId/download-url` — documents shared with the driver.
- `GET, POST /driver/deliveries/:requestId/messages`, `POST .../messages/read`, `GET /driver/messages/unread` — chat.

## When extending the module

Keep lifecycle and eligibility rules in services/policies rather than controllers. Preserve organization scoping, driver identity checks, transaction boundaries, and history when adding operations. The activity timeline covers request actions, email outcomes, milestones, document uploads/deletions, duplication, accessorial charges, and carrier, carrier rate and equipment changes; it is not a log of every delivery detail or stop-plan edit.

Request and response DTOs feed the generated API contract. After changing routes, DTOs, or schemas, run `pnpm generate:api-client` from the repository root. Do not edit generated SDK files or `openapi.json` manually.

## Customer relationship

Every delivery requires `customerId`. A composite foreign key enforces that its customer belongs to the same organization. Creating or replacing an assignment locks the customer in the delivery transaction; missing or foreign customers return 404, and archived customers return 409. Unchanged archived assignments remain valid for other permitted edits. Terminal deliveries retain their existing edit restrictions.

List and detail responses include the current customer name, id, and archive timestamp. Customer contact fields are not exposed through driver delivery responses. Renaming or archiving never rewrites existing delivery assignments.

The customer-link migration is development-only: it deletes milestone history and disposable deliveries (and their cascaded dependents) before adding the required column. Auth and organization data survive. Pause API/email workers before applying it; it is not a production backfill strategy.

## Customer locations

A stop may reference the customer location it was picked from (`customerLocationId`, nullable). The web stop editor fills the stop's location name, address, time zone and instructions from the location; the stop stores that copy, so editing or archiving the location never changes an existing load.

- A newly picked location (a new stop's reference, or a retained stop whose reference changes) must belong to the delivery's customer in the organization: anything else is a 404. An archived one is a 409. Create, stop-plan replacement and the individual stop endpoints share this check (`StopLocationsService`), which takes a shared lock on the locations so an archive cannot race the write.
- A retained stop keeps its reference even after the location is archived, and its other fields stay editable. `PUT /deliveries/:id/stops` keeps a retained stop's saved reference when `customerLocationId` is omitted; send `null` to detach it.
- A stop at exactly its location's address reuses the location's resolved coordinates instead of waiting for a lookup, also when its own lookup had failed; a stop whose address differs is geocoded as usual. A resolved retained stop whose address is unchanged keeps its own coordinates.
- Changing the delivery's customer clears every stop's reference; the addresses stay as typed ones.
- Duplicating a delivery keeps a stop's reference only while the location is not archived.
- Driver responses do not include the reference; drivers see the stop's own copy as before.

## Carrier, carrier rate and equipment

A delivery may reference a carrier (`carrierId`, nullable; a composite foreign key keeps it in the same organization). `rateCents` is the customer's rate and `carrierRateCents` what the broker pays the carrier; the margin (`rateCents − carrierRateCents`, negative for a loss) is derived on read and never stored. `truckNumber` and `trailerNumber` are trimmed, 1–20 characters.

- Create and edit accept only an active, non-archived carrier of the organization, locked in the write transaction (404 missing/foreign, 409 blocked/archived).
- Assigning a carrier copies its detention terms onto the load (`carrierDetentionFreeMinutes`/`carrierDetentionRateCents`), and each driver request records the load's carrier and terms when it is sent. Detention owed is attributed through them; see [accessorials](./accessorials/README.md#detention-owed-to-the-carrier).
- The carrier can change (or be removed) only while no driver request is active: a pending request returns 409 asking to revoke it first, an accepted one returns 409 because the driver works for the current carrier. Carrier rate and truck/trailer stay editable. A carrier change clears truck and trailer unless the same edit sets them, since they belonged to the previous carrier's driver.
- Carrier rate and margin are returned on list and detail only to actors with `rate:read`; others get `null`. `carrier_rate` activity events and payable accessorial events are hidden from them for the same reason.
- `carrier`, `carrier_rate` and `equipment_numbers` activity events record each change with the actor; equipment events say whether the broker or the driver made it.
- The assigned driver can set both numbers with `PUT /driver/deliveries/:requestId/equipment`, on accepting or later. It uses driver progress's ownership and lock rules: ownership is checked before and again under `withLockedDelivery`, and only an accepted assignment of an `active` delivery can change.
- Driver reads show the carrier's name, truck and trailer. Their `rateCents` is the carrier rate on a load with a carrier (null until set) and the load's rate otherwise, so a carrier's driver never sees the customer's rate.
- Duplicating a delivery does not copy the carrier, carrier rate or equipment numbers: each load is tendered again, and the source carrier may since have been blocked.

## Own drivers

A delivery may instead be run by a [roster driver](../roster-drivers/README.md) (`rosterDriverId`, nullable, composite foreign key within the organization). A load is either brokered or run by an own driver: a check constraint forbids both, create rejects both (400) and edit rejects a result with both (409).

- Create and edit accept only a non-archived roster driver of the organization, locked in the write transaction after the delivery (404 missing/foreign, 409 archived).
- A roster driver change sets truck and trailer from the roster unless the same write sends them; those changes write `equipment_numbers` activity. Removing the driver clears them, as a carrier change does.
- An edit can change or remove the roster driver only while no request is active (409 to revoke a pending one first, 409 once accepted).
- `POST /deliveries/:id/requests` takes `email` or `rosterDriverId`, exactly one. With a roster driver: 409 on a load with a carrier; otherwise the driver is put on the load (with their equipment if new) and **assigned**: the request is created `accepted` (`DriverRequestsRepository.createAssigned`), the delivery becomes `active`, the activity records `assigned`, and the driver is told by email and push that the load is theirs. The request is matched to their verified account when they have one; otherwise they claim it by their verified email when they next list their loads or requests. Assigning another roster driver revokes the previous request as usual, which is how a load is reassigned. A typed email that belongs to an unarchived roster driver, on a load without a carrier, is treated as that driver. Any other typed email on a load run by a roster driver is 409, so the load's driver and its active request always agree.
- List and detail return `rosterDriver { id, name, archivedAt }`. Duplicating a delivery does not copy it.
- Driver reads are unchanged: without a carrier the driver sees the load's rate.

## Documents

Brokers attach paperwork to a delivery: rate confirmations, bills of lading, invoices, receipts, or other files. Accepted types are PDF, JPEG, PNG and HEIC, stored exactly as uploaded, up to 25 MB each and 50 per delivery (pending and uploaded together). The vocabulary and limits live in `@roadvant/shared/delivery-documents`, so the web app rejects the same files before uploading.

Uploads never pass through the API:

1. `POST /deliveries/:deliveryId/documents` registers a `pending` row and returns a 15-minute presigned PUT whose content type and length are signed.
2. The browser PUTs the file straight to object storage.
3. `POST .../:documentId/finalize` checks the stored object with a HEAD request. A missing object is a 409 (upload again); an object of another size or type is deleted and also a 409. A matching object marks the row `uploaded` and writes a `document` activity event. Finalizing twice is a no-op.

Reads need `delivery:read`; uploads, edits and deletes need `document:manage`. Every lookup is scoped to the active organization and the delivery in the path, so a document id alone never discloses or changes anything. Download links are presigned for five minutes and fetched when a document is opened; they serve the file inline under its display name. Documents can be added to deliveries in any status, including completed and cancelled ones, because invoices often arrive afterwards.

Deleting is a soft delete: the document disappears immediately and a `document` activity event is written. An hourly BullMQ job purges deleted documents after 30 days and abandoned `pending` uploads after a day, deleting the row and the object in one transaction so neither is left without the other.

Drivers see only documents marked `visibleToDriver` (off by default, because a rate confirmation shows the broker's rate) on their own accepted assignment of an active or completed delivery, the same rule as the driver delivery detail. Pending offers, other drivers' assignments and hidden documents look missing.

## Chat

Each delivery has one chat thread. Organization users who may read the delivery (`delivery:read`) take part as **brokers**; the driver who holds the delivery's accepted request takes part as the **driver**, using the same assignment rule as driver proof (`holdsDriverAssignment`: their accepted request on an active or completed delivery). A revoked, released or reassigned driver loses the thread immediately; the next driver reads its whole history, because messages belong to the delivery, not the request. Cancelling a delivery records the accepted assignment it revoked (`deliveries.cancelled_assignment_id`): that driver keeps reading the thread, read-only, and the load stays in their history (`view=history`) so the chat is reachable. A driver revoked before the cancellation does not.

- Messages are trimmed text of 1–2000 characters (`@roadvant/shared/delivery-messages`), stored with the sender's role and listed newest first with a keyset cursor.
- The thread is read-only once the delivery is completed or cancelled: sends return 409, history stays readable. A send takes a share lock on the delivery (and the driver's request), so it cannot land after a completion, cancellation or revocation commits.
- Each participant has one read marker per delivery, the newest message they have seen; it only moves forward. Sending a message moves the sender's marker to it. `seenMessageId` is the newest message the viewer sent that the other side has read: for brokers, the current driver's marker; for the driver, the furthest broker marker.
- Unread counts are the other side's messages after the reader's marker, per open delivery (draft, awaiting driver, active), from one grouped query: `GET /deliveries/messages/unread` for the organization user, `GET /driver/messages/unread` per assignment for the driver. Closed deliveries are left out so their history never shows as a backlog.
- Each list response carries a `context` (load number, the broker's organization name, and the driver holding the accepted request, or null) so clients can title the thread without the delivery detail, which a cancelled load's driver no longer gets.
- Unread driver messages are also a Needs attention reason (`unread_messages`), per reader like the counts: the list, its attention view and count use the signed-in user's marker, so one broker reading a thread clears it only for them.
- Clients poll; there are no push notifications yet.

## Duplicating a delivery

`POST /deliveries/:id/duplicate` starts a new `draft` for brokers running the same lane again. It copies the customer, the customer and carrier references, notes, customer rate and load details, and the current stops' places, coordinates, geocode status, order, type and instructions. Appointment windows, milestones, driver requests, tracking, proof of delivery, documents and routing results start empty. The load number is unique per organization, so the caller supplies a new one. Any source status qualifies, and the customer is validated as on create, so an archived customer's load cannot be copied. The copy's timeline starts with a `duplicated` event naming the source load.
