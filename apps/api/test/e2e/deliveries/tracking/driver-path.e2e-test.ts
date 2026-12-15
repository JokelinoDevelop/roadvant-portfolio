import request from "supertest";

import { createTrackingHarness } from "./tracking-harness";

describe("driver delivery path (e2e)", () => {
  let h: Awaited<ReturnType<typeof createTrackingHarness>>;

  beforeEach(async () => {
    h = await createTrackingHarness(h?.app);
  });

  afterAll(async () => {
    await h.app.close();
  });

  const readPath = (cookie: string) =>
    request(h.app.getHttpServer())
      .get(`/api/v1/driver/deliveries/${h.assignment.requestId}/path`)
      .set("Cookie", cookie);

  it("returns the driver's own accepted points oldest first and hides them from others", async () => {
    const body = h.startBody();
    await h.start(body).expect(201);

    const capturedAt = (seconds: number) =>
      new Date(Date.parse(body.clientStartedAt) + seconds * 1000).toISOString();

    // Uploaded out of order: the path is ordered by capture time, not arrival.
    await h
      .post(`${body.sessionId}/points`, {
        installationId: body.installationId,
        points: [
          {
            sequence: 1,
            clientCapturedAt: capturedAt(2),
            latitude: 41.6,
            longitude: -88.1,
            accuracy: 5,
          },
          {
            sequence: 0,
            clientCapturedAt: capturedAt(1),
            latitude: 41.5,
            longitude: -88,
            accuracy: 5,
          },
        ],
      })
      .expect(200);

    const path = await readPath(h.owner.cookie).expect(200);

    expect(path.body.truncated).toBe(false);

    expect(
      path.body.data.map((point: { latitude: number; sessionId: string }) => [
        point.sessionId,
        point.latitude,
      ])
    ).toStrictEqual([
      [body.sessionId, 41.5],
      [body.sessionId, 41.6],
    ]);

    await readPath(h.foreign.cookie).expect(404);
  });
});
