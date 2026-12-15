// oxlint-disable eslint/no-await-in-loop -- The load generator paces uploads in real time.
import { setTimeout as sleep } from "node:timers/promises";

import { getQueueToken } from "@nestjs/bullmq";
import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import type { Queue } from "bullmq";
import { sql } from "drizzle-orm";

import { GEOFENCE_EVALUATION_QUEUE } from "@/deliveries/geofencing/geofence-evaluation.queue";
import { GeofenceSessionsRepository } from "@/deliveries/geofencing/geofence-sessions.repository";
import { REMAINING_DISTANCE_QUEUE } from "@/deliveries/routing/remaining-distance.queue";
import { TrackingPointsService } from "@/deliveries/tracking/tracking-points.service";

import { db } from "../helpers/test-database";
import { createFleet, positionAt } from "./fleet";
import type { Truck } from "./fleet";

/**
 * Geofencing under load: N trucks each record one fix a minute and upload in
 * batches (every 1, 2 or 5 minutes, like phones on varying signal); 3% of
 * batches arrive late, after the next one. Measures upload latency,
 * evaluation lag (oldest point waiting for the engine), queue depth and
 * table growth, then the containment query's plan.
 *
 *   LOAD_TRUCKS=1000 LOAD_MINUTES=10 pnpm exec vitest run --config vitest.config.load.ts
 *
 * Needs POSTGRES_* and REDIS_* for a disposable database: it adds rows.
 */
const TRUCKS = Number(process.env.LOAD_TRUCKS ?? 1000);
const MINUTES = Number(process.env.LOAD_MINUTES ?? 10);
const UPLOAD_CONCURRENCY = 64;
const LATE_SHARE = 0.03;
const SAMPLE_EVERY_MS = 5000;
const DRAIN_LIMIT_MS = 5 * 60_000;

type TruckState = Truck & {
  phaseMs: number;
  uploadEveryMs: number;
  nextUploadAt: number;
  nextMinute: number;
  held: { sequence: number; minute: number }[];
};

type Batch = { sequence: number; minute: number }[];

function depth(counts: Record<string, number>) {
  return Object.values(counts).reduce((sum, value) => sum + value, 0);
}

/**
 * What a due truck sends now: the points captured since its last upload,
 * then any batch held back earlier (a late upload). A batch may be held back
 * instead, to go out after the next one.
 */
function dueBatches(state: TruckState, now: number, runStart: number) {
  const capturedThrough = Math.floor((now - runStart - state.phaseMs) / 60_000);

  const batch: Batch = [];

  for (let minute = state.nextMinute; minute <= capturedThrough; minute += 1) {
    batch.push({ sequence: minute, minute });
  }

  state.nextMinute = capturedThrough + 1;
  state.nextUploadAt += state.uploadEveryMs;

  const [first] = batch;

  const holdBack =
    first !== undefined &&
    state.held.length === 0 &&
    ((state.sessionId.codePointAt(0) ?? 0) + first.minute) %
      Math.round(1 / LATE_SHARE) ===
      0;

  if (holdBack) {
    state.held = batch;

    return { batches: [], heldBack: true };
  }

  const { held } = state;
  state.held = [];

  return {
    batches: [batch, held].filter((points) => points.length > 0),
    heldBack: false,
  };
}

function percentile(values: number[], share: number) {
  const sorted = values.toSorted((a, b) => a - b);

  return (
    sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))] ?? 0
  );
}

async function tableBytes(table: string) {
  const result = await db.execute<{ bytes: string }>(
    sql`SELECT pg_total_relation_size(${table}::regclass)::text AS bytes`
  );

  return Number(result.rows[0]?.bytes ?? 0);
}

async function pointCount() {
  const result = await db.execute<{ count: string }>(
    sql`SELECT count(*)::text AS count FROM delivery_tracking_points`
  );

  return Number(result.rows[0]?.count ?? 0);
}

async function runPool<T>(items: T[], worker: (item: T) => Promise<void>) {
  let next = 0;

  await Promise.all(
    Array.from(
      { length: Math.min(UPLOAD_CONCURRENCY, items.length) },
      async () => {
        while (next < items.length) {
          const item = items[next];
          next += 1;

          if (item !== undefined) {
            await worker(item);
          }
        }
      }
    )
  );
}

describe(`geofencing load: ${TRUCKS} trucks for ${MINUTES} minutes`, () => {
  let app: INestApplication;

  beforeAll(async () => {
    const { AppModule } = await import("@/app.module");

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it("keeps uploads fast and evaluation current", async () => {
    const uploads = app.get(TrackingPointsService);
    const sessions = app.get(GeofenceSessionsRepository);

    const evaluationQueue = app.get<Queue>(
      getQueueToken(GEOFENCE_EVALUATION_QUEUE)
    );

    const routingQueue = app.get<Queue>(
      getQueueToken(REMAINING_DISTANCE_QUEUE)
    );

    const startedAt = new Date(Date.now() - 30_000);
    const fleet = await createFleet(TRUCKS, startedAt);
    const runStart = Date.now();

    const pointsBytesBefore = await tableBytes("delivery_tracking_points");
    const pointsBefore = await pointCount();

    const intervals = [
      60_000, 60_000, 60_000, 60_000, 60_000, 120_000, 120_000, 120_000,
      300_000, 300_000,
    ];

    const states: TruckState[] = fleet.map((truck, index) => {
      const phaseMs = (index * 7919) % 60_000;
      const uploadEveryMs = intervals[index % intervals.length] ?? 60_000;

      return {
        ...truck,
        phaseMs,
        uploadEveryMs,
        nextUploadAt: runStart + phaseMs + uploadEveryMs,
        nextMinute: 0,
        held: [],
      };
    });

    const latencies: number[] = [];
    let uploadCount = 0;
    let lateBatches = 0;
    let maxLagMs = 0;
    let maxEvaluationQueue = 0;
    let maxRoutingQueue = 0;
    const endAt = runStart + MINUTES * 60_000;

    const sampler = setInterval(() => {
      void (async () => {
        const oldest = await sessions.findOldestWaitingPointAt();

        maxLagMs = Math.max(
          maxLagMs,
          oldest ? Date.now() - oldest.getTime() : 0
        );

        const [evaluation, routing] = await Promise.all([
          evaluationQueue.getJobCounts(
            "waiting",
            "active",
            "delayed",
            "prioritized"
          ),
          routingQueue.getJobCounts(
            "waiting",
            "active",
            "delayed",
            "prioritized"
          ),
        ]);

        maxEvaluationQueue = Math.max(maxEvaluationQueue, depth(evaluation));
        maxRoutingQueue = Math.max(maxRoutingQueue, depth(routing));
      })();
    }, SAMPLE_EVERY_MS);

    async function upload(state: TruckState, points: Batch) {
      const began = performance.now();

      await uploads.upload(state.driverId, state.sessionId, {
        installationId: state.installationId,
        points: points.map(({ sequence, minute }) => ({
          sequence,
          clientCapturedAt: new Date(
            runStart + state.phaseMs + minute * 60_000
          ).toISOString(),
          ...positionAt(state, minute),
          accuracy: 8,
        })),
      });

      latencies.push(performance.now() - began);
      uploadCount += 1;
    }

    while (Date.now() < endAt) {
      const now = Date.now();
      const due = states.filter((state) => state.nextUploadAt <= now);

      const work = due.map((state) => ({
        state,
        ...dueBatches(state, now, runStart),
      }));

      lateBatches += work.filter(({ heldBack }) => heldBack).length;

      await runPool(work, async ({ state, batches }) => {
        for (const batch of batches) {
          await upload(state, batch);
        }
      });

      await sleep(250);
    }

    const uploadsEndedAt = Date.now();
    let drainedAt: number | null = null;

    while (Date.now() - uploadsEndedAt < DRAIN_LIMIT_MS) {
      if (!(await sessions.findOldestWaitingPointAt())) {
        drainedAt = Date.now();
        break;
      }

      await sleep(1000);
    }

    clearInterval(sampler);

    const pointsAdded = (await pointCount()) - pointsBefore;

    const pointsBytes =
      (await tableBytes("delivery_tracking_points")) - pointsBytesBefore;

    const visits = await db.execute<{
      stop_visits: string;
      zone_visits: string;
    }>(sql`
      SELECT (SELECT count(*) FROM stop_visits)::text AS stop_visits,
        (SELECT count(*) FROM zone_visits)::text AS zone_visits
    `);

    const [sample] = fleet;

    const plan = await db.execute<{ "QUERY PLAN": string }>(sql`
      EXPLAIN (ANALYZE, BUFFERS)
      SELECT p.sequence FROM delivery_tracking_points p
      WHERE p.session_id = ${sample?.sessionId ?? ""} AND p.sequence > -1
      ORDER BY p.sequence LIMIT 500
    `);

    const report = {
      trucks: TRUCKS,
      minutes: MINUTES,
      uploads: uploadCount,
      lateBatches,
      pointsAdded,
      uploadMs: {
        p50: Math.round(percentile(latencies, 0.5)),
        p95: Math.round(percentile(latencies, 0.95)),
        p99: Math.round(percentile(latencies, 0.99)),
        max: Math.round(Math.max(0, ...latencies)),
      },
      maxEvaluationLagSeconds: Math.round(maxLagMs / 1000),
      drainSecondsAfterLastUpload:
        drainedAt === null
          ? null
          : Math.round((drainedAt - uploadsEndedAt) / 1000),
      maxEvaluationQueue,
      maxRoutingQueue,
      pointsTableBytesPerPoint:
        pointsAdded > 0 ? Math.round(pointsBytes / pointsAdded) : null,
      visits: visits.rows[0],
      pointPagePlan: plan.rows.map((row) => row["QUERY PLAN"]),
    };

    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);

    expect(drainedAt).not.toBeNull();
  });
});
