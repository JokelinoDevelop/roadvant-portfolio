# Carriers module

In freight brokerage the broker does not employ drivers: it hires a carrier (a trucking company identified by its MC and DOT numbers) whose driver moves the load. Carriers are organization-owned. A load without a carrier still works for organizations that move freight with their own drivers, which they keep in the [roster](../roster-drivers/README.md).

## Permissions

The `carrier` resource in `@roadvant/shared/organization-permissions` has `read`, `create`, `update` and `archive`. Every role reads; owners, managers and brokers hold all four, and dispatchers may also update. Detention terms are carrier pay: carrier responses clear them without `rate:read`, and create or update refuses them without `rate:update`. Blocking/unblocking and the driver address book need `update`; archiving needs `archive`. The performance endpoint also needs `delivery:read`. IDs of another tenant look missing (404).

## Profile

Required trimmed name; optional MC and DOT numbers, primary contact (name, email, phone), dispatch email, notes, and default detention terms owed to the carrier (free minutes, hourly rate in minor units; null mirrors what the customer is charged, see [accessorials](../deliveries/accessorials/README.md)). The terms are copied onto a load when the carrier is assigned, so changing them affects only loads assigned afterwards.

MC and DOT numbers are stored normalized by `normalizeCarrierNumber` (`@roadvant/shared/carriers`): an optional `MC`/`DOT`/`USDOT` prefix and separators are dropped, as are leading zeros, so `MC-012345` and `12345` are the same number. Input without 1–8 digits is rejected rather than truncated. Each number is unique per organization when present (`409`); different organizations may record the same carrier.

## Status and archive

- `status` is `active` or `blocked` (`POST /carriers/:id/block|unblock`). Blocking is for carriers the broker must stop using (safety, fraud, service).
- `archivedAt` hides a carrier from the directory (`POST /carriers/:id/archive|unarchive`), like customers. Archived carriers stay editable.

Blocked or archived carriers cannot be assigned to a delivery (`409`); loads that already reference one keep it and show its current status. Assignment, block and archive lock the same carrier row, so a carrier blocked concurrently cannot gain a load.

## Drivers

`/carriers/:carrierId/drivers` is the carrier's address book: name, email (lowercased, unique per carrier, including archived entries — unarchive instead of re-adding), phone and `archivedAt`. Drivers are not organization members. Assignment still sends an email-based driver request; picking a carrier driver in the web app fills the email, and sending to a new email offers to save it to the carrier's drivers.

## Performance

`GET /carriers/:id/performance` is computed live by `CarrierPerformanceService` in the analytics module: loads (all non-cancelled, completed, most recent creation), on-time percentage and average dwell at pickups and drop-offs of completed loads (the analytics report's stop rules), and non-waived detention owed to the carrier per currency (by the carrier each payable was created for; omitted for actors without `rate:read`). The analytics report has a by-carrier breakdown too.

## HTTP entry points

- `GET, POST /carriers` — paginated list (`search` over name/MC/DOT, also matching a number typed as `MC-012345`; `status`, `archived`; `sortBy` name, completed loads or on-time share), create. Each row carries the carrier's record (booked and completed loads, on-time share of completed loads' stops, most recent load), counted only among customers the viewer sees.
- `GET, PATCH /carriers/:id`; `POST /carriers/:id/block|unblock|archive|unarchive`.
- `GET /carriers/:id/performance`.
- `GET, POST /carriers/:carrierId/drivers` (`includeArchived`); `PATCH .../:driverId`; `POST .../:driverId/archive|unarchive`.
