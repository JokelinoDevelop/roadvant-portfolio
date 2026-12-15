# Notifications

Tells people about events on deliveries. A notification is one row per recipient in `notifications`.

## From delivery facts

`deliveries` records what happened, not who is told: each change records a fact in the outbox in its own transaction (`core/outbox/outbox-topics.ts`, for example `delivery.completed` or `driver-request.declined`, carrying ids and the actor only). After commit the relay delivers it to `delivery-events/DeliveryEventsOutboxHandler` (consumer `delivery-notifications`), which reads what the notification shows (load number, stop label, driver) and writes the notifications through `NotificationWriter`. The notification rows and the inbox record commit in one transaction (`processInTransaction`), so a fact delivered twice notifies once, and a failed attempt leaves nothing behind and is retried. Notifications therefore arrive about a second after the change, at least once; the dedupe keys make a repeated write a no-op per recipient. A fact about a delivery that no longer exists (an erased organization) notifies nobody.

Driver kinds also record `delivery.pushes-pending` in that transaction, so the push is queued after the notification commits.

`AttentionNotifier` (time-based detection) lives here and calls `NotificationWriter` directly.

## Kinds

Broker kinds go to every member of the delivery's organization whose role can read deliveries, except the actor (`NotificationWriter.notifyOrganization`).

| Kind | Trigger | Fact (recorded by) | Dedupe key |
| --- | --- | --- | --- |
| `request_accepted` | The driver accepts a request | `driver-request.accepted` (`DriverDecisionsService`) | `request_accepted:<requestId>` |
| `request_declined` | The driver declines a request | `driver-request.declined` (`DriverDecisionsService`) | `request_declined:<requestId>` |
| `request_expired` | A pending request passes its expiry (attention rule `request_expired`) | none: `AttentionNotifier` writes it | `request_expired:<requestId>` |
| `stop_arrived` | An arrival is recorded where there was none | `delivery.stop-arrived` (`MilestonesService`, broker, driver and detected) | `stop_arrived:<stopId>` |
| `delivery_completed` | The delivery is completed | `delivery.completed` (`DeliveriesService.complete`) | `delivery_completed:<deliveryId>` |
| `running_late` | The projected arrival passes the next stop's window (attention rule `running_late`) | none: `AttentionNotifier` writes it | `running_late:<deliveryId>:<stopId>` |
| `location_lost` | Tracking is silent past the threshold (attention rule `no_location`) | none: `AttentionNotifier` writes it | `location_lost:<deliveryId>:<lastSignalAt>` |
| `proof_uploaded` | The driver saves proof of delivery for a stop | `delivery.proof-uploaded` (`DriverProofService.saveStopProof`) | `proof_uploaded:<stopId>` |
| `check_in_answered` | The driver answers a check-in | `check-in.answered` (`DriverCheckInsService`) | `check_in_answered:<checkInId>` |
| `check_in_unanswered` | A check-in passes its reply window unanswered | `check-in.unanswered` (`DeliveryCheckInsService.closeEnding`, from the scan) | `check_in_unanswered:<checkInId>` |

Driver kinds go to the driver a request was sent to: the user it was matched to, or else the user whose verified email it was sent to (`NotificationWriter.notifyRequestDriver`). Nobody is notified when no account matches; the request email still goes out.

| Kind | Trigger | Fact (recorded by) | Dedupe key |
| --- | --- | --- | --- |
| `driver_request_received` | A broker sends a request | `driver-request.sent` (`BrokerDriverRequestsService`) | `driver_request_received:<requestId>` |
| `driver_request_withdrawn` | The request is revoked: by the broker, by a resend, or by completing or cancelling the delivery | `driver-request.withdrawn` (`DriverRequestRevocationService`) | `driver_request_withdrawn:<requestId>` |
| `driver_stops_changed` | The stops of an accepted delivery change | `driver-request.stops-changed` (`StopPlansService`) | `driver_stops_changed:<requestId>:<5-minute window>` |
| `driver_message_received` | The broker's team writes on the thread | `delivery.broker-message-sent` (`DeliveryMessagesService.sendAsBroker`) | `driver_message_received:<requestId>:<2-minute window>` |
| `driver_check_in_requested` | A check-in is requested, by a dispatcher or the scan | `check-in.requested` (`DeliveryCheckInsService`) | `driver_check_in_requested:<checkInId>` |

Stop edits and chat come in bursts, so their keys are per time window: a burst pushes once.

The dedupe key names the occurrence; `(recipient_user_id, dedupe_key)` is unique and writes use `ON CONFLICT DO NOTHING`. Retries, repeated scans and several API instances therefore store one row per person. Running late again for the same stop does not notify; a later stop does. A new silence after the phone reported again has a new last signal, so it notifies again. A phone that uploads an old backlog in chunks a scan apart can move the last signal while still silent and notify twice for one outage; that is accepted, since backlog chunks normally land seconds apart.

## Time-based detection

`detection/AttentionNotifier` scans every 60 seconds. `AttentionCandidatesRepository` pages through open deliveries by id (partial index `deliveries_open_id_idx`) with the Needs attention view's own lateral joins and the shared rule conditions from `delivery-attention.rules.ts`, so a notification and the view always agree. Each page first looks up which occurrences were already notified, so a condition that keeps holding costs no writes. One failing occurrence is logged and skipped; a scan never throws, and the next scan retries.

Each scan also drives driver check-ins (`deliveries/check-ins`): it first ends open check-ins (expired ones notify `check_in_unanswered`, ones that no longer apply are voided), then asks the driver of each `running_late` or `no_location` candidate to check in, which the check-in rules allow at most once an hour per load.

## Reading

`NotificationsController` serves the signed-in user's own rows in their active organization: a cursor-paginated list (newest first, optional `unread=true`), the unread count, the unread notifications by delivery (`unread-by-delivery`: per delivery the count, when the newest arrived and a headline, which is the newest of the kinds in `ACTION_NOTIFICATION_KINDS` or else the newest; deliveries whose headline waits on the office come first), mark one read and mark all read. The list and mark-all-read take an optional `deliveryId`, which narrows them to one delivery. Another user's or organization's notification is a 404. Mark-read keeps the first read time, so both writes are idempotent.

## Driver push

Each driver notification gets a `notification_deliveries` row (channel `push`) in the same transaction, `pending`, or `skipped` while `PUSH_NOTIFICATIONS_ENABLED` is off. The table is shared by every optional channel; the row is the source of truth and a job carries only its id.

- The service that writes the row also records a `delivery.pushes-pending` outbox message in the same transaction (`core/outbox`). After commit the relay hands it to `DriverPushOutboxHandler`, which queues the delivery's pending pushes and throws on failure, so the relay retries. `PushReconciler` still re-queues anything pending every minute, which also covers pushes whose attempts are not used up.
- `PushProcessor` loads the row, the driver's tokens (`driver/push`) and sends through Expo (`ExpoPushClient`, `expo-server-sdk`). No token: `skipped`. A `DeviceNotRegistered` ticket deletes that token. Other failures retry three times with exponential backoff, then `failed`. Fifteen minutes later a receipt check deletes tokens Expo reports as unregistered. Logs carry ids only.
- The text is lock-screen safe (`push-copy.ts`): the load number and a short phrase, never a customer, address or message body. `data` carries the kind and request id for the app's deep link.
- A token belongs to one Better Auth session. Registering it from another session moves it; signing out or revoking the session deletes it (foreign key cascade), and sending skips tokens whose session has expired. A shared phone therefore never receives the previous driver's pushes, and the app has nothing to unregister. An offline sign-out leaves the server session, and so the token, until it expires or the next driver signs in on the phone.
- A failure anywhere in a send counts as an attempt; after three the push is `failed`, and the reconciler never re-queues a push that used its attempts.

## Preferences

Each member chooses, per broker kind and per organization, whether a notification reaches their inbox and whether it is also emailed (`notification_preferences`, `GET`/`PUT /notification-preferences`). No row means the default (`preferences/notification-preference-defaults.ts`): every kind in the inbox, email on for `request_declined`, `request_expired`, `running_late` and `check_in_unanswered`. Email needs the inbox: muting a kind writes no notification for that person, so nothing is emailed either. `NotificationWriter.notifyOrganization` reads the choices in the same query that finds the recipients.

## Broker email

For each recipient with email on, the writer records an `email` row in `notification_deliveries` with the notification. `email/NotificationEmailReconciler` queues pending emails every 30 seconds; notifications are written inside many different changes, and email does not need to be faster than that. `NotificationEmailProcessor` sends one template for every kind (`@roadvant/email` `DeliveryNotificationEmail`): the title and sentence from `@roadvant/shared/notification-copy`, the same words the web inbox shows, a button to the delivery on `WEB_APP_URL` and a footer link to the notification settings. A recipient who has left the organization is skipped. Each email gets three attempts in all, with backoff, then it is `failed`; delivery is at least once, so a failure after the mail server accepted it can repeat it; the in-app notification and the change that caused it are never affected.

## Retention

`cleanup/` registers an hourly BullMQ job that deletes notifications older than 90 days, in batches.

## Adding a kind

1. Add the value to `NOTIFICATION_KINDS` in `@roadvant/shared/notifications` and generate a migration (`pnpm db:generate`).
2. Add its payload to `notificationContentSchema` (`notification.schema.ts`) and the response union in `dto/notifications.dto.ts`, then `pnpm generate:api-client`.
3. Add a builder with its dedupe key to `notification-events.ts`.
4. If an existing fact covers it, map that fact in `delivery-events/delivery-event-notifications.service.ts`. Otherwise add a fact topic and schema to `core/outbox/outbox-topics.ts` (ids and the actor only, with a `version`; add it to `DELIVERY_FACT_TOPICS`), record it with `OutboxWriter.add` in the change's transaction next to its activity event, and map it here. Time-based kinds call `NotificationWriter` from the scan instead.
5. For a driver kind, add its push text to `push/push-copy.ts` and its route to the app's `notification-routing.ts`. For a broker kind, add its sentence and title to `@roadvant/shared/notification-copy` (read by the web inbox and the email) and its icon to the web inbox's `notification-item.tsx`.
