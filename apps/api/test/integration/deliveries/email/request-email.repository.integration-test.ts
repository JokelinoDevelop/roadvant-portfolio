import type { TestingModule } from "@nestjs/testing";
import { eq } from "drizzle-orm";

import {
  deliveryActivityEvents,
  requestEmailDispatches,
} from "@/core/database/schemas";
import { ActivityWriterRepository } from "@/deliveries/activity/activity-writer.repository";
import { DeliveriesRepository } from "@/deliveries/delivery/deliveries.repository";
import { DriverRequestsRepository } from "@/deliveries/driver-requests/driver-requests.repository";
import { RequestEmailOutcomeService } from "@/deliveries/email/request-email-outcome.service";
import { RequestEmailDispatchRepository } from "@/deliveries/email/request-email.repository";

import { db } from "../../../helpers/test-database";
import {
  createIntegrationDeliveryOrganization,
  createRepositoryTestModule,
  resetIntegrationDatabase,
} from "../../helpers/database-harness";

async function createDispatchFixture(
  deliveries: DeliveriesRepository,
  requests: DriverRequestsRepository,
  dispatches: RequestEmailDispatchRepository
) {
  const { organizationId, userId, customerId } =
    await createIntegrationDeliveryOrganization();

  const delivery = await deliveries.create(organizationId, userId, {
    customerId,
    loadNumber: "LOAD-EMAIL-CLAIM",
  });

  const request = await requests.create(
    delivery.id,
    userId,
    "driver@example.test",
    null
  );

  const dispatch = await dispatches.create(request.id);

  return { delivery, request, dispatch };
}

async function claimDispatch(
  dispatches: RequestEmailDispatchRepository,
  dispatchId: string
): Promise<number> {
  const claimAttempt = await dispatches.claim(dispatchId, 60_000);

  if (claimAttempt === null) {
    throw new Error("Email dispatch could not be claimed");
  }

  return claimAttempt;
}

describe("request email dispatch repository (integration)", () => {
  let moduleRef: TestingModule;
  let deliveries: DeliveriesRepository;
  let requests: DriverRequestsRepository;
  let dispatches: RequestEmailDispatchRepository;
  let outcomes: RequestEmailOutcomeService;

  beforeAll(async () => {
    moduleRef = await createRepositoryTestModule([
      DeliveriesRepository,
      DriverRequestsRepository,
      RequestEmailDispatchRepository,
      RequestEmailOutcomeService,
      ActivityWriterRepository,
    ]);

    deliveries = moduleRef.get(DeliveriesRepository);
    requests = moduleRef.get(DriverRequestsRepository);
    dispatches = moduleRef.get(RequestEmailDispatchRepository);
    outcomes = moduleRef.get(RequestEmailOutcomeService);
  });

  beforeEach(async () => {
    await resetIntegrationDatabase();
  });

  afterAll(async () => {
    await moduleRef.close();
  });

  it.each(["sent", "failed", "suppressed", "retry release"] as const)(
    "ignores a stale worker's %s transition after the lease is reclaimed",
    async (transition) => {
      const { delivery, request, dispatch } = await createDispatchFixture(
        deliveries,
        requests,
        dispatches
      );

      const firstClaim = await claimDispatch(dispatches, dispatch.id);

      await db
        .update(requestEmailDispatches)
        .set({ claimExpiresAt: new Date(0) })
        .where(eq(requestEmailDispatches.id, dispatch.id));

      const secondClaim = await claimDispatch(dispatches, dispatch.id);
      expect(firstClaim).toBe(1);
      expect(secondClaim).toBe(2);

      switch (transition) {
        case "sent": {
          await outcomes.markSent(dispatch.id, firstClaim);
          break;
        }

        case "failed": {
          await outcomes.markFailed(dispatch.id, "stale failure", firstClaim);
          break;
        }

        case "suppressed": {
          await outcomes.markSuppressed(dispatch.id, firstClaim);
          break;
        }

        case "retry release": {
          await dispatches.releaseForRetry(dispatch.id, firstClaim);
          break;
        }

        default: {
          throw new Error(`Unsupported transition: ${transition}`);
        }
      }

      expect(await dispatches.latest(request.id)).toMatchObject({
        status: "sending",
        attemptCount: 2,
      });

      const activity = await db
        .select({ id: deliveryActivityEvents.id })
        .from(deliveryActivityEvents)
        .where(eq(deliveryActivityEvents.deliveryId, delivery.id));

      expect(activity).toEqual([]);
    }
  );

  it("returns the incremented attempt count for each successful claim", async () => {
    const { dispatch } = await createDispatchFixture(
      deliveries,
      requests,
      dispatches
    );

    const firstClaim = await dispatches.claim(dispatch.id, 60_000);

    await db
      .update(requestEmailDispatches)
      .set({ claimExpiresAt: new Date(0) })
      .where(eq(requestEmailDispatches.id, dispatch.id));

    const secondClaim = await dispatches.claim(dispatch.id, 60_000);

    expect(firstClaim).toBe(1);
    expect(secondClaim).toBe(2);
  });

  it("records a current claim's sent transition and activity", async () => {
    const { delivery, request, dispatch } = await createDispatchFixture(
      deliveries,
      requests,
      dispatches
    );

    const claimAttempt = await claimDispatch(dispatches, dispatch.id);

    await outcomes.markSent(dispatch.id, claimAttempt);

    expect(await dispatches.latest(request.id)).toMatchObject({
      id: dispatch.id,
      status: "sent",
      attemptCount: 1,
    });

    const activity = await db
      .select({ details: deliveryActivityEvents.details })
      .from(deliveryActivityEvents)
      .where(eq(deliveryActivityEvents.deliveryId, delivery.id));

    expect(activity).toHaveLength(1);

    expect(activity[0]?.details).toMatchObject({
      kind: "email_dispatch",
      requestId: request.id,
      status: "sent",
    });
  });

  it("returns the transition row for a current claim", async () => {
    const { request, dispatch } = await createDispatchFixture(
      deliveries,
      requests,
      dispatches
    );

    const claimAttempt = await claimDispatch(dispatches, dispatch.id);
    const transition = await dispatches.markSent(dispatch.id, claimAttempt);

    expect(transition).toMatchObject({
      id: dispatch.id,
      requestId: request.id,
      failureSummary: null,
    });

    expect(transition?.updatedAt).toBeInstanceOf(Date);
  });
});
