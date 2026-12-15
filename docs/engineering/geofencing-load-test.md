# Geofencing load test (2026-11-17)

How tracking uploads and the geofence engine behave with 1,000 and 5,000 trucks recording at once, and what was changed or decided because of it.

## Setup

- **Script:** `apps/api/test/load/geofence.load-test.ts` (run with `LOAD_TRUCKS=… LOAD_MINUTES=… pnpm exec vitest run --config vitest.config.load.ts` against a disposable database; it adds rows).
- **Traffic:** each truck records one fix a minute and uploads in batches every 1, 2 or 5 minutes (50/30/20%), through `TrackingPointsService.upload` (session checks, delivery lock, inserts, scheduling), 64 uploads in flight. 3% of batches are held back and sent after the next one, so the engine replays late points. Each truck approaches its first stop, stays 6 minutes and leaves, so every truck opens, confirms and closes a visit. 20 company zones per organization of 250 trucks.
- **Server:** one API process (uploads, BullMQ workers and the reconciler together, as deployed), PostgreSQL 18.7 with PostGIS 3.7 and Redis in Docker (OrbStack) on an Apple M4 Pro (14 cores, 24 GB). No routing provider. Each run lasts 10 minutes of real time.

## Results

|  | 1,000 trucks | 5,000 trucks |
| --- | --- | --- |
| Uploads / points | 5,856 / 8,796 | 29,301 / 44,011 |
| Late batches | 133 | 625 |
| Upload latency p50 / p95 / p99 / max | 28 / 37 / 42 / 195 ms | 41 / 55 / 60 / 85 ms |
| Evaluation lag (oldest waiting point), max | 0 s | 0 s |
| Backlog after the last upload | none | none |
| Geofence queue depth, max | 4 | 21 |
| ETA queue depth, max | 2,738 (before the fix below) | 10 |
| Points table growth | 282 bytes/point | 293 bytes/point |
| Stop visits recorded | 1,001 | 5,943 |
| Reading a session's page of points | index-only scan, 0.05 ms | index-only scan, 0.06 ms |

Evaluation kept up at both loads: 5,000 trucks are about 83 points a second, and each evaluation is one transaction per session page under the delivery lock. The containment query's plan (a range read on the session's points through `tracking_points_session_sequence_uidx`, no sequential scan) is also asserted by `stop-visits.integration-test.ts`.

## What the test exposed and what changed

- **ETA refreshes queued without bound.** They shared the driving-distance queue, whose limiter lets one job through every 1.6 s for the whole app (the hosted providers' rate), even with no provider configured. At 1,000 trucks the queue reached 2,738 jobs and kept growing. ETA refreshes now have their own queue (`remaining-distance`); its limiter applies only when a provider is configured, and without one jobs run four at a time. At 5,000 trucks it peaked at 10.
- **Refresh cadence** (Part H1) now follows the distance to the stop: 10 minutes beyond 2 hours, 5 beyond 45 minutes, 2 closer. With a hosted provider (about 37 requests a minute at the current limit), fresh ETAs for a large fleet are bounded by the provider, not by this code: a fleet of thousands needs a self-hosted router and a higher limit. The approach alert stays within 2 minutes of its threshold.

## Decision: the points table stays as it is

No partitioning and no time-series store. The measurements show no index or vacuum problem: every read is by session through the unique `(session_id, sequence)` index that upload idempotency relies on, and retention deletes per delivery, not per time range. A time-partitioned table would need the partition key in that unique index. Revisit only if measurements of a much larger table (tens of millions of rows; this test added 53,000 to a small one) show index bloat or slow vacuum, and then partition by a key that keeps the idempotency guarantee.

## Limits of this test

- One machine runs the load, the API and the database; production would split them, so these are conservative for latency but say nothing about network round trips.
- The tables were small; reads are index lookups whose cost grows with the logarithm of the table size.
- No routing provider: provider-bound ETA freshness is a capacity question for the provider, discussed above.
