import { randomUUID } from "node:crypto";

import { TransactionHost } from "@nestjs-cls/transactional";
import type { TestingModule } from "@nestjs/testing";
import { eq, sql } from "drizzle-orm";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import {
  deliveryTrackingCommands,
  deliveryTrackingSessions,
  driverRequests,
} from "@/core/database/schemas";
import { OrganizationLockRepository } from "@/core/organization-lock/organization-lock.repository";
import { OrganizationLockService } from "@/core/organization-lock/organization-lock.service";
import { DeliveryLocksRepository } from "@/deliveries/delivery/delivery-locks.repository";
import { DeliveryTransactionsService } from "@/deliveries/delivery/delivery-transactions.service";
import { DeliveryOutermostTransactionRequiredError } from "@/deliveries/delivery/delivery.exceptions";
import { TrackingCommandsRepository } from "@/deliveries/tracking/tracking-commands.repository";
import { TrackingCommandsService } from "@/deliveries/tracking/tracking-commands.service";
import { TrackingSessionsRepository } from "@/deliveries/tracking/tracking-sessions.repository";
import { TrackingCommandTransactionRequiredError } from "@/deliveries/tracking/tracking.exceptions";

import { db } from "../../../helpers/test-database";
import {
  createRepositoryTestModule,
  resetIntegrationDatabase,
} from "../../helpers/database-harness";
import { createTrackingAssignment, trackingGate } from "./tracking.fixtures";

describe("tracking transaction and command persistence", () => {
  let moduleRef: TestingModule;
  let transactions: DeliveryTransactionsService;
  let commands: TrackingCommandsService;
  let sessions: TrackingSessionsRepository;
  let host: TransactionHost<DrizzleTransactionAdapter>;

  beforeAll(async () => {
    moduleRef = await createRepositoryTestModule([
      TrackingCommandsRepository,
      TrackingCommandsService,
      DeliveryLocksRepository,
      TrackingSessionsRepository,
      DeliveryTransactionsService,
      OrganizationLockRepository,
      OrganizationLockService,
    ]);

    transactions = moduleRef.get(DeliveryTransactionsService);
    commands = moduleRef.get(TrackingCommandsService);
    sessions = moduleRef.get(TrackingSessionsRepository);
    host = moduleRef.get(TransactionHost);
  });

  beforeEach(resetIntegrationDatabase);

  afterAll(async () => {
    await moduleRef.close();
  });

  it("rolls back both session and command state when work fails", async () => {
    const input = await createTrackingAssignment();

    await expect(
      transactions.withLockedDelivery(input.deliveryId, [input.driverId], () =>
        commands.executeOrReplay(
          {
            actorId: input.driverId,
            commandId: randomUUID(),
            operation: "start",
            subjectId: input.requestId,
            payload: { sessionId: input.id },
          },
          async () => {
            await sessions.insert(input);

            throw new Error("Transaction interrupted");
          }
        )
      )
    ).rejects.toThrow("Transaction interrupted");

    expect(await db.select().from(deliveryTrackingSessions)).toEqual([]);
    expect(await db.select().from(deliveryTrackingCommands)).toEqual([]);
  });

  it("replays concurrent commands without creating a second session", async () => {
    const input = await createTrackingAssignment();

    const identity = {
      actorId: input.driverId,
      commandId: randomUUID(),
      operation: "start",
      subjectId: input.requestId,
      payload: { sessionId: input.id, installationId: input.installationId },
    };

    const start = () =>
      transactions.withLockedDelivery(input.deliveryId, [input.driverId], () =>
        commands.executeOrReplay(identity, async () => {
          await sessions.insert(input);

          return { sessionId: input.id, startedAt: "2026-10-29T12:00:00.000Z" };
        })
      );

    const [first, retry] = await Promise.all([start(), start()]);

    expect(first).toEqual({
      sessionId: input.id,
      startedAt: "2026-10-29T12:00:00.000Z",
    });

    expect(retry).toEqual(first);
    expect(await db.select().from(deliveryTrackingSessions)).toHaveLength(1);

    expect(await db.select().from(deliveryTrackingCommands)).toMatchObject([
      { outcome: first },
    ]);

    // JSON object key order is not part of command identity.
    expect(
      await transactions.withLockedDelivery(input.deliveryId, [], () =>
        commands.executeOrReplay(
          {
            ...identity,
            subjectId: identity.subjectId.toUpperCase(),
            payload: {
              installationId: input.installationId,
              sessionId: input.id,
            },
          },
          () => Promise.reject(new Error("Must replay"))
        )
      )
    ).toEqual(first);

    await Promise.all(
      [
        { ...identity, payload: { sessionId: randomUUID() } },
        { ...identity, operation: "stop" },
        { ...identity, subjectId: randomUUID() },
      ].map((conflict) =>
        expect(
          transactions.withLockedDelivery(input.deliveryId, [], () =>
            commands.executeOrReplay(conflict, () => ({ unexpected: true }))
          )
        ).rejects.toMatchObject({ status: 409 })
      )
    );
  });

  it("keeps command UUIDs isolated by actor", async () => {
    const first = await createTrackingAssignment();
    const other = await createTrackingAssignment();
    const commandId = randomUUID();

    await Promise.all(
      [first, other].map((input) =>
        transactions.withLockedDelivery(input.deliveryId, [], () =>
          commands.executeOrReplay(
            {
              actorId: input.driverId,
              commandId,
              operation: "start",
              subjectId: input.requestId,
              payload: {},
            },
            () => ({ driverId: input.driverId })
          )
        )
      )
    );

    expect(await db.select().from(deliveryTrackingCommands)).toHaveLength(2);
  });

  it("serializes repository starts for one driver across organizations", async () => {
    const first = await createTrackingAssignment();
    const second = await createTrackingAssignment(first.driverId);

    const results = await Promise.allSettled(
      [first, second].map((input) =>
        transactions.withLockedDelivery(
          input.deliveryId,
          [input.driverId],
          async () => {
            const open = await sessions.findOpenForDriver(input.driverId);

            if (open) {
              return { conflict: open.id };
            }

            const created = await sessions.insert(input);

            return { sessionId: created.id };
          }
        )
      )
    );

    expect(results.every((result) => result.status === "fulfilled")).toBe(true);
    expect(await db.select().from(deliveryTrackingSessions)).toHaveLength(1);

    expect(
      results.filter(
        (result) => result.status === "fulfilled" && "conflict" in result.value
      )
    ).toHaveLength(1);
  });

  it("retries with the new driver when reassignment changes the locked snapshot", async () => {
    const first = await createTrackingAssignment();
    const replacement = await createTrackingAssignment();
    const locks = moduleRef.get(DeliveryLocksRepository);
    const locked = trackingGate();
    const release = trackingGate();

    const reassign = host.withTransaction(async () => {
      await locks.lockDrivers([first.driverId]);
      locked.resolve();
      await release.promise;

      await host.tx
        .update(driverRequests)
        .set({
          matchedUserId: replacement.driverId,
          acceptedBy: replacement.driverId,
        })
        .where(eq(driverRequests.id, first.requestId));
    });

    await locked.promise;

    const start = transactions.withLockedDelivery(
      first.deliveryId,
      [],
      async () => {
        // The callback must hold the new driver's lock, not the stale driver only.
        const [row] = await host.tx
          .select()
          .from(driverRequests)
          .where(eq(driverRequests.id, first.requestId));

        await expect(
          db.transaction((tx) =>
            tx.execute(
              sql`SELECT id FROM users WHERE id = ${replacement.driverId} FOR UPDATE NOWAIT`
            )
          )
        ).rejects.toMatchObject({ cause: { code: "55P03" } });

        return row?.matchedUserId;
      }
    );

    try {
      await vi.waitFor(async () => {
        const waiting = await db.execute(
          sql`SELECT pid FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock' AND query LIKE '%users%for no key update%'`
        );

        expect(waiting.rows.length).toBeGreaterThan(0);
      });
    } finally {
      release.resolve();
    }

    await reassign;
    expect(await start).toBe(replacement.driverId);
  });

  it("refuses use without a transaction or nested transaction retries", async () => {
    const input = await createTrackingAssignment();

    await expect(
      commands.executeOrReplay(
        {
          actorId: input.driverId,
          commandId: randomUUID(),
          operation: "start",
          subjectId: input.requestId,
          payload: {},
        },
        () => Promise.resolve({ ok: true })
      )
    ).rejects.toBeInstanceOf(TrackingCommandTransactionRequiredError);

    await expect(
      host.withTransaction(() =>
        transactions.withLockedDelivery(input.deliveryId, [], () =>
          Promise.resolve({ ok: true })
        )
      )
    ).rejects.toBeInstanceOf(DeliveryOutermostTransactionRequiredError);

    expect(
      await db
        .select()
        .from(deliveryTrackingCommands)
        .where(eq(deliveryTrackingCommands.actorId, input.driverId))
    ).toEqual([]);
  });
});
