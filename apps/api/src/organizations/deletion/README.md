# Organization deletion and export

An owner can export the organization's records and schedule the organization for deletion. Both are owner-only (`organization: ["delete"]`).

## Export (`../export/`)

`POST /organizations/export` starts a background job (one pending per organization, enforced by a partial unique index) that reads customers, locations, contacts, carriers, carrier drivers, own drivers (roster), deliveries, stops and accessorials, writes them as CSV (`csv.ts`: RFC 4180, ISO-8601 UTC instants, formula-looking text defused) into a ZIP, and stores it at `organization-exports/<organizationId>/<exportId>.zip`. Columns that reference people's accounts (`*By`) and storage keys are left out. Documents and proof-of-delivery files are not included in this version.

The owner who asked gets an email; the settings page shows the export and `GET /organizations/export/:id/download-url` returns a five-minute link. Files expire after seven days and an hourly job deletes them with their rows. Pending exports are requeued at startup; the last failed attempt, or a failure to queue the job at all, marks the export `failed` so the owner can ask again. There is no in-app notification: the inbox is built around deliveries and every member, and an owner-only notice did not justify a new kind.

## Scheduled deletion

1. `POST /organizations/deletion/code` emails the owner a code (`auth/confirmation-codes`, shared with account deletion).
2. `POST /organizations/deletion` with the organization's name and the code withdraws pending driver requests (each through the broker revoke command, which tells the driver), then in one transaction locks the organization row, re-checks that none is left and sets `deletionRequestedAt` and `deletionScheduledFor` (30 days). Every member is emailed.
3. `POST /organizations/deletion/cancel` clears the schedule any time before the date, unlocking the organization; members are emailed.

### The lock

While `deletionRequestedAt` is set, every write is refused with one error (`OrganizationDeletionScheduledException`, 409) by `OrganizationLockService`. The lock lives in `core/organization-lock/` (`CoreOrganizationLockModule`, global), because it guards every organization-scoped endpoint, not only deletion. It is called from:

- `OrganizationLockGuard`, which `RequireOrganizationPermissions` attaches to every organization-scoped endpoint. Reads pass, and so do handlers marked `@AllowedWhileDeletionScheduled()` (export and cancel).
- `DeliveryTransactionsService.withLockedDelivery`, under the delivery lock, so driver commands, tracking uploads and broker lifecycle writes are refused too. It share-locks the organization row, so a write racing the scheduling transaction waits and then sees the lock.
- The driver writes that do not use that boundary: proof uploads and stop proof (`DriverProofService`) and chat messages (`DeliveryMessagesService.sendAsDriver`).
- Better Auth's organization writes (update, member role, remove member, accept invitation) in `auth.config.ts`. Better Auth's `/organization/delete` is disabled.

Members can still sign in and read, mark notifications and messages read and change their own notification preferences (personal state, marked `@AllowedWhileDeletionScheduled()`); drivers keep read access to their deliveries. Leaving the organization stays possible.

## Erasure

An hourly sweep queues every organization past its date (which also finishes any interrupted erasure) and emails owners three days before; `deletionReminderSentAt` is claimed atomically, so a late or missed sweep still reminds exactly once. The `erase` job:

1. deletes every stored object under `proof-of-delivery/<id>/`, `delivery-documents/<id>/` and `organization-exports/<id>/`;
2. deletes tracking sessions in batches of 200 (their points cascade), the largest tables;
3. in one transaction, re-checks the organization is due, deletes the rows whose foreign keys would refuse the cascade (stop milestone history, `restrict`; cancellation email records, `no action`), clears sessions whose active organization it was (former members land on `/welcome`), and deletes the organization row; foreign keys cascade to everything else it owns;
4. lists the storage prefixes again, for any file that finished uploading after the first pass. An export built while its organization was erased deletes its own file when it finds its row gone.

Each step is idempotent, so a retry after any failure continues where the last one stopped. A platform admin's `DELETE /organizations/:id` makes the deletion due now and queues the same job, so it also removes files; a request never erases a tenant inline.
