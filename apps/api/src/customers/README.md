# Customers module

Customers are organization-owned businesses used by delivery jobs. All endpoints, including the sub-resources below, require an active organization; reads need `customer:read` (every role) and writes `customer:manage` (owner, manager, broker). IDs belonging to another tenant are treated as missing (404), and so are a location or contact addressed through another customer of the same organization.

## Profile and billing

Profiles include a required trimmed company name, optional email, phone and notes, optional detention overrides (free minutes and hourly rate in minor units; null uses the organization default, see `deliveries/accessorials/`), billing basics, creator and timestamps. Empty optional strings normalize to null. Strict write schemas reject server-owned ids, organization and archive fields. Duplicate names are allowed.

Billing is display and edit only; nothing enforces it:

- `billingAddress` — one multi-line text block, as printed on an invoice.
- `paymentTermsDays` — net days, 0–365, or null when not agreed.
- `creditLimitCents` + `creditLimitCurrency` — an amount in minor units of a supported ISO 4217 currency with two decimals (like accessorials). The two are sent together and are both set or both null (400 otherwise); a database check enforces the same.

`GET /customers` supports paginated literal name search and active (default) or archived status. Each row carries the customer's all-time record: `loadCount` (cancelled loads excluded), `openLoads` (neither completed nor cancelled), `onTimePercent` over its completed loads' stops (the analytics report's stop rule; null until one is measured) and `lastLoadAt`. `sortBy` orders by `name` (default), `loadCount`, `onTimePercent` or `lastLoadAt`; customers with no on-time figure or no load come last in either direction, ties fall back to the name, and the id keeps pages deterministic. Create, get, patch and idempotent archive/unarchive endpoints return the saved profile. Archived profiles remain editable; unarchiving returns them to the active directory and makes them available for new delivery assignments. There is no hard-delete endpoint.

Every delivery requires a customer from its organization. Archive and new assignment lock the same customer row, so archived customers cannot gain new assignments. Existing deliveries preserve their customer relationship and show current name and archive state. Organization deletion cascades customer data.

## Locations

`/customers/:customerId/locations` holds the customer's facilities: name (e.g. "Main DC"), street, city and country (required), region and postal code, IANA time zone, optional free-text receiving hours, dock/gate notes, default stop instructions and `archivedAt`. Locations are archived and unarchived instead of deleted, like carrier drivers; archived customers' locations stay editable.

A location is geocoded like a stop (`core/geocoding/`): it is saved `pending` and queued after the write commits, the geocoding worker records `resolved` coordinates or `unresolved` for a miss, and `failed` after the service keeps erroring. An address edit clears the coordinates and queues a new lookup; other edits keep them. Stops and locations share one rate-limited queue, so Nominatim's one-request-per-second limit holds for the whole app, and the worker reconciles anything left pending every five minutes. `STOP_GEOCODING_ENABLED` switches both on (the name predates locations). Unarchiving a location still pending queues it again, since the worker skips archived ones.

Stops reference a location through `customerLocationId`; see [deliveries](../deliveries/README.md#customer-locations). `CustomerLocationsService.lockForStops` is the rule other slices use: it locks the referenced locations of the delivery's customer and rejects a newly picked one that is missing or foreign (404) or archived (409).

## Contacts

`/customers/:customerId/contacts` holds people at the customer: name, email (lowercased, unique per customer including archived entries — unarchive instead of re-adding; 409), phone, role (`shipping`, `receiving`, `billing` or `other`), optional notes and `archivedAt`. The web app suggests current contacts' emails when a tracking link is emailed. Contacts receive nothing on their own.

## Performance

`GET /customers/:id/performance` is computed live by `CustomerPerformanceService` in the analytics module, mirroring carrier performance: loads (all non-cancelled, completed, most recent creation), revenue (the rates of completed loads, per currency — rates are US cents today, so at most one entry), on-time percentage and average dwell at pickups and drop-offs of completed loads (the analytics report's stop rules), and non-waived detention charged to the customer per currency. An optional `from`/`to` date range (both or neither, at most 366 days, read on the organization's calendar with the analytics range rules) narrows every figure to the loads created in it, so the tiles always describe one set of loads; the response echoes the range and zone, or `null` for all-time. Revenue reveals rates, so it is empty for actors without `rate:read`.

## HTTP entry points

- `GET, POST /customers`; `GET, PATCH /customers/:id`; `POST /customers/:id/archive|unarchive`; `GET /customers/:id/performance` (`from`, `to`).
- `GET, POST /customers/:customerId/locations` (`includeArchived`); `PATCH .../:locationId`; `POST .../:locationId/archive|unarchive`.
- `GET, POST /customers/:customerId/contacts` (`includeArchived`); `PATCH .../:contactId`; `POST .../:contactId/archive|unarchive`.
