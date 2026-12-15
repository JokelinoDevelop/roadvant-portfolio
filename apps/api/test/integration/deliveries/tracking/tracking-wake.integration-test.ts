import type { TestingModule } from "@nestjs/testing";
import { eq } from "drizzle-orm";

import { deliveryTrackingSessions } from "@/core/database/schemas";
import { TrackingWakeRepository } from "@/deliveries/tracking/wake/tracking-wake.repository";
import { TrackingWakeService } from "@/deliveries/tracking/wake/tracking-wake.service";
import { TrackingWakeQueue } from "@/notifications/push/tracking-wake.queue";

import { db } from "../../../helpers/test-database";
import {
  createRepositoryTestModule,
  resetIntegrationDatabase,
} from "../../helpers/database-harness";
import { insertPoints } from "../geofencing/geofencing.fixtures";
import {
  createTrackingAssignment,
  insertTrackingSession,
} from "./tracking.fixtures";

// Wakes are sent only with pushes switched on.
vi.mock(import("@/env"), async (importOriginal) => {
  const actual = await importOriginal();

  return { env: { ...actual.env, PUSH_NOTIFICATIONS_ENABLED: true } };
});

/** The fixture session starts at 12:00; minutes after that. */
function at(minutes: number) {
  return new Date(Date.parse("2026-10-29T12:00:00.000Z") + minutes * 60_000);
}

/** A recording session whose only point is at `lastPointMinute`. */
async function recordingSession(lastPointMinute: number) {
  const session = await createTrackingAssignment();
  await insertTrackingSession(session);

  await insertPoints(session.id, [
    {
      latitude: 41.99,
      longitude: 21.42,
      sequence: 0,
      minute: lastPointMinute,
    },
  ]);

  return session;
}

describe("silent tracking wake-ups (integration)", () => {
  let moduleRef: TestingModule;
  let wakes: TrackingWakeService;
  const enqueue = vi.fn<TrackingWakeQueue["enqueue"]>();

  beforeAll(async () => {
    moduleRef = await createRepositoryTestModule([
      TrackingWakeRepository,
      TrackingWakeService,
      { provide: TrackingWakeQueue, useValue: { enqueue } },
    ]);

    wakes = moduleRef.get(TrackingWakeService);
  });

  beforeEach(async () => {
    await resetIntegrationDatabase();
    enqueue.mockReset();
  });

  afterAll(async () => {
    await moduleRef.close();
  });

  it("wakes a session quiet for 8 minutes, then at most every 15 minutes", async () => {
    const quiet = await recordingSession(0);
    const reporting = await recordingSession(6);

    await wakes.wakeQuietSessions(at(9));
    await wakes.wakeQuietSessions(at(10));

    expect(enqueue.mock.calls).toStrictEqual([[quiet.id, quiet.driverId]]);

    // Fifteen minutes on, the quiet phone is woken again, and the phone
    // that went quiet at minute 6 is woken on its own clock.
    enqueue.mockClear();
    await wakes.wakeQuietSessions(at(24));

    expect(enqueue.mock.calls).toHaveLength(2);
    expect(enqueue).toHaveBeenCalledWith(quiet.id, quiet.driverId);
    expect(enqueue).toHaveBeenCalledWith(reporting.id, reporting.driverId);
  });

  it("leaves a phone alone once it reports again, and never wakes an ended session", async () => {
    const recovered = await recordingSession(0);
    const ended = await recordingSession(0);

    await db
      .update(deliveryTrackingSessions)
      .set({ endedAt: at(5), endReason: "driver_stop" })
      .where(eq(deliveryTrackingSessions.id, ended.id));

    await insertPoints(recovered.id, [
      { latitude: 41.99, longitude: 21.42, sequence: 1, minute: 8 },
    ]);

    await wakes.wakeQuietSessions(at(9));

    expect(enqueue).not.toHaveBeenCalled();
  });
});
