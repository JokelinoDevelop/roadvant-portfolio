# Geofencing

The engine that turns a truck's uploaded points into **visits**: "this session was inside this place from A to B". Everything location-based (detected arrivals and departures, wrong-place warnings, facility wait times, company-zone alerts, presence evidence for detention, the off-route marker) is a consumer of those facts or of the same per-point query. Adding a consumer never changes detection.

## Rules that shape it

1. **Facts are separate from decisions.** The engine writes visits; consequences read them. A visit is never retracted by late data.
2. **PostGIS decides geometry, TypeScript decides time.** `ContainmentRepository.findFlaggedPoints` is the only geometric question: for each point of a page, which stops and company zones contain it (arrival area and wider exit boundary), and how far it is from the leg's route. `geofence-evaluator.ts` applies the rules over time (enter, dwell, exit, drive-by) as pure functions over those flags. Shapes are a circle (position plus radius) or an outline polygon, stored in `geography` columns and tested with the fragments in `geofences/arrival-area.sql.ts`.
3. **Incremental, ordered, idempotent.** Each tracking session has a cursor (`geofenceCursorSequence`); a page is evaluated under the delivery lock (`withLockedDelivery`), and every write has a natural key, so a duplicated or concurrent job changes nothing.

## Pipeline

1. `TrackingPointsService.upload` commits points, marks a rewind when a point arrives at or below the cursor (`geofenceRewindSequence`), and after commit calls `GeofenceEvaluationQueue.scheduleSession`. Stop changes and recorded milestones record a `delivery.stops-changed` or `delivery.next-stop-changed` outbox message, whose handler calls `enqueueAfterStopChange`; geocoding results (a worker) call `scheduleAfterStopChange`. A new next stop can make an earlier visit count.
2. The queue (`geofence-evaluation.queue.ts`) deduplicates per session (`keepLastIfActive`), so a busy session has at most one waiting job. `GeofenceEvaluationReconciler` re-enqueues every 60 s any session that is behind (open, or ended within 24 hours), so a lost job only delays work.
3. `GeofenceEvaluationProcessor` (concurrency 4) evaluates up to 20 pages of 500 points, then yields to other sessions. After commit it schedules the ETA refresh when a milestone moved the next stop.
4. `StopVisitsService.evaluateNextPage`, inside the lock:
   - replays a pending rewind first (`VisitReplayService`): the window from just before the late point to the cursor is evaluated from scratch and merged with `mergeReplay` (closed visits stay; open ones may be corrected; missed ones are added);
   - reads the next page and keeps only points it may evaluate (`evaluablePoints`): it stops at a missing sequence until the gap fills or the point after it has waited 5 minutes, so shuffled uploads give the same visits;
   - drops unreliable points (`usablePoints`: accuracy worse than 100 m, spikes, after the session's cutoff);
   - runs each **track** (`VisitTracks`: stops, then company zones) through `evaluateVisits` from the open visits stored for the session, and writes the transitions with `VisitWriter` (the open visit row holds the engine's state, a pending exit included);
   - carries the off-route stretch (`off-route.ts`), saves the cursor and the session's last position (the newest usable point, never moved back by a late page; roster availability and the driver ranking read it), and hands the new facts to `VisitConsequencesService`.

## Visits

A visit opens at the first point inside a place's arrival area and is confirmed after staying for the dwell (3 minutes for stops, 1 for zones). It closes once the truck is outside the exit boundary (a circle 1.5x its radius, an outline grown by 75 m) for 2 minutes or 2 accepted points, whichever comes first; `exitedAt` is the last inside point. A silence while inside never closes a visit. An unconfirmed visit that ends is a drive-by and is deleted. Stop visits (`stop_visits`) and zone visits (`zone_visits`) are separate tables with the same shape, partial unique indexes allowing one open visit per session and place, and a natural key on `(session, place, enteredAt)`.

Thresholds and their reasons are in `geofences/geofence.thresholds.ts`.

## Consequences

`VisitConsequencesService.afterEvaluation` runs in the evaluator's transaction, after every evaluation (even one without new facts):

- **Facility wait times**: a closed stop visit at a saved facility refreshes its typical dwell (`customer_location_dwell`).
- **Detected arrivals and departures** (`DetectedStopProgressService.reconcile`): with the organization's switch on and the assignment started, the next stop's earliest qualifying visit records its arrival, and its confirmed exit the departure, through `MilestonesService.recordDetected` (source `detected`, linked to the visit). State-based, so a tap, a stop edit and late data in any order end in the same state. A human entry is never overwritten. Completion stays manual.
- **Activity**: with the switch off, a confirmed stop visit appears as a `stop_visit` activity entry instead.
- **Visited out of order**: a confirmed visit to a stop that is still not next and not arrived flags the stop (`StopWarningsService`).
- **Company zones** (`ZoneAlertsService`): records `delivery.zone-entered` on confirmation and `delivery.zone-exited` on close, when the zone asks; notifications turn them into `zone_entered` and `zone_exited` after commit. A confirmed open visit to a restricted zone in a tracking session is the `inside_restricted_zone` attention reason.

Outside the engine but on the same facts: approach alerts and emails (`deliveries/approach`) use the stored ETA; "arrival tapped far from the stop" checks the tap against the latest position in the tap's own transaction; detention evidence (`accessorials/detention/presence-evidence.ts`) reads the visit.

## Off route

The ETA job stores the first route of each leg as the session's corridor (`RouteCorridorRepository`): the provider's encoded polyline, decoded and simplified by PostGIS. Refreshes to the same stop keep it, so a truck is measured against the road it was given. The containment query returns each point's distance to it while it leads to the current next stop. `routeOffSince` is the first point of the current stretch more than 8 km away; readers show "Off route N min" once the stretch has lasted 10 minutes by the latest point, on the row, the tracking map and the running-late notification's text. It is never an alert by itself (detours for fuel, rest and closures are normal), and there is no marker without a current route.

## Stopped en route

The same pass carries the session's stationary stretch (`stopped-en-route.ts`): the trip summary's stay-point rule (within 150 m of the stretch's first point) over accepted points, ended by any point inside a stop's or zone's exit boundary, since waiting there is the visit's business. It is stored all or nothing on the session (`stationarySince`, its position, `stationaryPointAt`). A replay recomputes it from the stretch's stored start when that is earlier than the visit window, otherwise from the window's start, so late points that extend or break a stretch give the same result as points in order. Readers show it after 20 minutes (`stoppedEnRouteMinMs`) while its latest point is younger than `locationQuietMs`.

## Observability

The processor logs, per job and at debug level, pages, points, the lag from the oldest point's receipt, replays and visits opened, confirmed and closed (counts only, no positions). `GET /api/health/geofencing` (monitoring, not readiness) is down while the oldest point waiting in an open session is older than 10 minutes. Load results are in `docs/engineering/geofencing-load-test.md`.

## Adding a consumer of visits

1. Decide whether it needs a new fact or reads existing ones. Most read: write a service that takes `EvaluationContext` and the new `VisitFact`s (or queries visits), and call it from `VisitConsequencesService.afterEvaluation`. Filter facts by `place`.
2. It runs inside the evaluator's transaction under the delivery lock: no network calls. Queue outbound work (emails, pushes) through an intent row and its own queue, as `deliveries/approach` does; tell people by recording a fact (`OutboxWriter`), never by writing notifications.
3. Facts are delivered once, but evaluation runs often: make the consumer state-based or keyed by the visit (`visitId` in a dedupe key), never "on every call".
4. Test at the integration layer with the engine (`test/integration/deliveries/geofencing/`, `GEOFENCE_ENGINE_PROVIDERS`), uploading a track with `visitTrack`.

## Adding a kind of place

Give its table the arrival-area columns (`geo_position` generated from latitude and longitude, `arrival_radius_meters`, `arrival_outline`) with GiST indexes, add it as a candidate set in `ContainmentRepository`, add a visit table and a `VisitStore`, and register a track in `VisitTracks` with its rules.
