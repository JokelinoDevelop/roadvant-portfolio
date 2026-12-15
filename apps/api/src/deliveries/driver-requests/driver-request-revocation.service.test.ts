import { describe, expect, it } from "vitest";
import { mock } from "vitest-mock-extended";

import type { OutboxWriter } from "@/core/outbox/outbox-writer.service";

import type { ActivityWriterRepository } from "../activity/activity-writer.repository";
import type { RequestEmailOutcomeService } from "../email/request-email-outcome.service";
import type { TrackingClosureService } from "../tracking/tracking-closure.service";
import { DriverRequestRevocationService } from "./driver-request-revocation.service";
import type { DriverRequestsRepository } from "./driver-requests.repository";
import type { DriverRequest } from "./driver-requests.types";

describe("request revocation", () => {
  it("revokes, appends the request event, then suppresses queued email", async () => {
    const calls: string[] = [];
    const driverRequestsRepository = mock<DriverRequestsRepository>();

    driverRequestsRepository.revoke.mockImplementation((_id, _actorId, now) => {
      calls.push("request");

      return Promise.resolve(now);
    });

    const activityWriter = mock<ActivityWriterRepository>();

    activityWriter.append.mockImplementation(() => {
      calls.push("activity");

      return Promise.resolve();
    });

    const emailOutcomeService = mock<RequestEmailOutcomeService>();

    emailOutcomeService.suppressQueued.mockImplementation(() => {
      calls.push("email");

      return Promise.resolve();
    });

    const service = new DriverRequestRevocationService(
      driverRequestsRepository,
      activityWriter,
      emailOutcomeService,
      mock<TrackingClosureService>(),
      mock<OutboxWriter>()
    );

    await service.revoke(
      mock<DriverRequest>({ id: "request-1", email: "driver@example.test" }),
      { id: "delivery-1", organizationId: "org-1", loadNumber: "L-100" },
      "actor-1"
    );

    expect(calls).toStrictEqual(["request", "activity", "email"]);

    expect(driverRequestsRepository.revoke).toHaveBeenCalledWith(
      "request-1",
      "actor-1",
      expect.any(Date)
    );

    expect(activityWriter.append).toHaveBeenCalledWith(
      expect.objectContaining({
        id: "request:request-1:revoked",
        deliveryId: "delivery-1",
        actorId: "actor-1",
        details: {
          kind: "driver_request",
          requestId: "request-1",
          email: "driver@example.test",
          action: "revoked",
        },
      })
    );

    expect(emailOutcomeService.suppressQueued).toHaveBeenCalledWith(
      "request-1"
    );
  });
});
