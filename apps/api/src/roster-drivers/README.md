# Roster drivers module

Dispatch companies and small carriers run their own trucks. A **roster driver** is one of the organization's own drivers, saved with contact and equipment details so a load can be assigned by picking a name instead of a carrier. It is an address, not a login: the driver accepts loads in the driver app with their own account and is not an organization member. Brokers who only hire carriers never need it; see [carriers](../carriers/README.md) for a carrier's own address book of drivers.

## Permissions

The `rosterDriver` resource in `@roadvant/shared/organization-permissions` has `read`, `create`, `update` and `archive`, like `carrier`: every role reads, owners, managers and brokers hold all four, and dispatchers may also update. The performance endpoint also needs `delivery:read`. Assigning a driver to a load is a delivery write and needs `delivery:update`. IDs of another tenant look missing (404).

## Profile

Required trimmed name and email; optional phone, truck number, trailer number (1–20 characters, as on deliveries), home base and notes. Blank optional text clears the field. The email is lowercased and unique per organization, archived entries included (`409`): unarchive instead of re-adding. Different organizations may keep the same person.

The **home base** is where the driver is based: city, region and country together, street and postal code optional (`roster_drivers_home_base_complete_check`). It is geocoded through the shared geocoding queue as the `roster_driver_home` target (`home-base/`), at city level when there is no street; an address edit resets it to pending and a lookup only lands on the address it was made for. `home_position` is generated from its coordinates.

`archivedAt` hides a driver from the roster (`POST /roster-drivers/:id/archive|unarchive`). Archived drivers stay editable and keep the loads they already run, but cannot be put on a load (`409`). Assignment and archive lock the same row, so a driver archived concurrently cannot gain a load.

## Availability

Derived from the driver's open loads on every read and never stored (`roster-driver-availability.sql.ts`), so the list, the picker and the driver page always agree:

- `on_load` — an `active` delivery run by the driver whose request was accepted. `lastLocationAt` is the session's `lastPositionAt` — the newest accepted point the geofence engine evaluated on that assignment's open tracking session, stored on the session so no read scans points — null once tracking stops. It follows the engine: a fix arrives after its evaluation (usually within a minute, up to the 5-minute wait for a missing sequence), and points too vague to trust (accuracy worse than 100 m) never move it.
- `pending_request` — an `awaiting_driver` delivery run by the driver whose pending request has not expired. Assignment through the deliveries module accepts the request at once, so only requests from before direct assignment are in this state.
- `free` — neither. A planned draft does not make a driver busy.

`on_load` wins when both apply; the response names the load.

## Assignment

A delivery's `rosterDriverId` (composite foreign key within the organization) is exclusive with `carrierId` (`deliveries_one_assignee_check`). See [deliveries](../deliveries/README.md#own-drivers) for how create, edit and driver requests set it.

## Ranking candidates for a pickup

`GET /roster-drivers/candidates` (`candidates/`, needs `rosterDriver:read` and `delivery:read`) returns every current driver of the organization, best first, for a pickup given as `deliveryId` (that load's first current pickup and its window; another organization's load is 404) or as `latitude`/`longitude` with an optional `windowStart`/`windowEnd`. A load whose pickup is not located yet returns `pickup: null` and the drivers unranked. It informs and never decides: no driver is left out, and nothing is assigned.

- **Origin** (`roster-driver-origin.sql.ts`, beside the availability helper and composed with it): on a load, the final current stop of that load; otherwise the final stop of the most recently completed load, if it completed within `RECENT_DROP_MAX_AGE_DAYS` (5); otherwise the home base; else `unknown`. A final stop without coordinates gives no origin and the next rule applies. While on a load and tracking, the session's last position is returned for the map only.
- **Free at**: now when free or with a pending request. On a load, the final stop's ETA when it is the next stop and the deliveries' ETA rule (`delivery-eta.sql.ts`) has one, otherwise the end of its appointment window, never earlier than now; unknown without either.
- **Distance**: `ST_Distance` from the origin to the pickup in PostGIS. **Drive time** is estimated as distance × 1.3 at 80 km/h (`candidate-ranking.ts`).
- **Feasibility**: free-at plus drive time against the window's end, as lateness is judged elsewhere: `makes_it`, `tight` (arrives in its last 30 minutes), `late`, or `unknown` without an origin, a free-at time or a window end.
- **Order**: makes it, tight, late, unknown; within each the free drivers before those with a pending request or on a load, then by drive time (unknown distance last), then by name.
- **Routing**: the five best drivers with an origin get a routed drive time from one matrix request to the provider (OSRM `table`, openrouteservice `matrix`), with a 2.5 s timeout, outside any transaction, then the list is ranked again. Results are cached in Redis for 10 minutes by origin and pickup rounded to about 100 m. Requests share an app-wide budget of 10 a minute and 400 a day (within openrouteservice's free matrix quota), apart from the queues' own spacing, so pickers can never exhaust the provider. The whole lookup, cache included, gives up after 3 s, so a Redis outage cannot hold the picker. No provider, a spent budget, a timeout or an error keeps the estimates (a failed request keeps the drive times already cached) (`driveSource: "estimated"`); the endpoint never fails because of routing.

A roster is tens to a few hundred drivers, so the read is one bounded query with per-driver lateral lookups through the deliveries' and stops' indexes.

## Positions for the roster's map

`GET /roster-drivers/positions` (`rosterDriver:read`) returns every current driver with their availability and where they are now, read through the same origin rules as the ranking: on a load, the truck's last tracked position (`live`), or no position while it is not reporting; otherwise the recent last drop, then the home base. A driver on a load also carries `headingTo`, the town of the load's final stop. Nothing is ranked or routed, and a load outside the viewer's customer scope keeps its status without its id or its end.

## Performance

`GET /roster-drivers/:id/performance` is computed live by `RosterDriverPerformanceService` in the analytics module: loads (all non-cancelled, completed, created in the last 30 days, most recent creation) and on-time percentage and average dwell at pickups and drop-offs of completed loads, with the analytics report's stop rules. Driver pay and detention are out of scope.

The driver page's current, upcoming and past loads come from `GET /deliveries?rosterDriverId=…`.

## HTTP entry points

- `GET, POST /roster-drivers` — paginated list (`search` over name, email, phone, truck and trailer; `availability`; `archived`; `sortBy` name, `completedLoads` or `onTimePercent`), create. Each row carries the driver's all-time `completedLoads` and `onTimePercent` (`roster-driver-record.sql.ts`), counted over the customers the viewer sees.
- `GET, PATCH /roster-drivers/:id`; `POST /roster-drivers/:id/archive|unarchive`.
- `GET /roster-drivers/candidates`.
- `GET /roster-drivers/positions`.
- `GET /roster-drivers/:id/performance`.
