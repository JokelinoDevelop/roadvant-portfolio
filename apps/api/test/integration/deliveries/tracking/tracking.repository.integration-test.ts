import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";

import { db } from "../../../helpers/test-database";
import { resetIntegrationDatabase } from "../../helpers/database-harness";
import {
  createTrackingAssignment,
  insertTrackingSession,
} from "./tracking.fixtures";

describe("tracking persistence (integration)", () => {
  beforeEach(resetIntegrationDatabase);

  it("allows exactly one simultaneous open session across organizations", async () => {
    const first = await createTrackingAssignment();
    const second = await createTrackingAssignment(first.driverId);

    const results = await Promise.allSettled([
      insertTrackingSession(first),
      insertTrackingSession(second),
    ]);

    expect(
      results.filter((result) => result.status === "fulfilled")
    ).toHaveLength(1);

    expect(
      results.filter((result) => result.status === "rejected")
    ).toMatchObject([{ reason: { cause: { code: "23505" } } }]);

    const rows = await db.execute(
      sql`SELECT id FROM delivery_tracking_sessions WHERE ended_at IS NULL`
    );

    expect(rows.rows).toHaveLength(1);
  });

  it("rejects sessions with a foreign organization, assignment or driver", async () => {
    const first = await createTrackingAssignment();
    const other = await createTrackingAssignment();

    await Promise.all(
      [
        { ...first, organizationId: other.organizationId },
        { ...first, requestId: other.requestId },
        { ...first, driverId: other.driverId },
      ].map((invalid) =>
        expect(insertTrackingSession(invalid)).rejects.toMatchObject({
          cause: { code: "23503" },
        })
      )
    );

    await expect(insertTrackingSession(first)).resolves.toMatchObject({
      rowCount: 1,
    });
  });

  it("preserves session history while allowing resumption after a stop", async () => {
    const input = await createTrackingAssignment();

    await expect(insertTrackingSession(input)).resolves.toMatchObject({
      rowCount: 1,
    });

    await db.execute(
      sql`UPDATE delivery_tracking_sessions SET ended_at = '2026-10-29T12:05:00Z', end_reason = 'driver_stop' WHERE id = ${input.id}`
    );

    await insertTrackingSession({ ...input, id: randomUUID() });

    const rows = await db.execute(
      sql`SELECT id FROM delivery_tracking_sessions`
    );

    expect(rows.rows).toHaveLength(2);
  });
});
