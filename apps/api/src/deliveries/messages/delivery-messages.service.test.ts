import { MAX_DELIVERY_MESSAGE_LENGTH } from "@roadvant/shared/delivery-messages";
import { beforeEach, describe, expect, it } from "vitest";
import { mock } from "vitest-mock-extended";

import type { OrganizationLockService } from "@/core/organization-lock/organization-lock.service";
import type { OutboxWriter } from "@/core/outbox/outbox-writer.service";

import { DeliveryNotFoundException } from "../delivery/delivery.exceptions";
import { DriverAssignmentNotFoundException } from "../driver-requests/driver-requests.exceptions";
import {
  DeliveryChatClosedException,
  DeliveryMessageNotFoundException,
  DeliveryMessagesCursorInvalidException,
} from "./delivery-messages.exceptions";
import { DeliveryMessagesRepository } from "./delivery-messages.repository";
import { DeliveryMessagesService } from "./delivery-messages.service";
import { sendDeliveryMessageSchema } from "./dto/delivery-messages.dto";

const ORG_ID = "org-1";
const DELIVERY_ID = "delivery-1";
const BROKER_ID = "broker-1";
const DRIVER_ID = "driver-1";
const REQUEST_ID = "request-1";

const thread = {
  organizationId: ORG_ID,
  deliveryId: DELIVERY_ID,
  status: "active" as const,
};

function message(id: string, senderId = BROKER_ID) {
  return {
    id,
    body: "On my way",
    senderRole:
      senderId === DRIVER_ID ? ("driver" as const) : ("broker" as const),
    sender: { id: senderId, name: "Someone" },
    createdAt: new Date("2026-11-12T10:00:00Z"),
  };
}

/** The broker-side thread fields for a delivery held by `driverId`, or by nobody. */
function heldBy(driverId: string | null) {
  return {
    loadNumber: "L-100",
    currentDriverId: driverId,
    currentRequestId: driverId ? REQUEST_ID : null,
    currentRequestEmail: driverId ? "driver@example.com" : null,
  };
}

describe(DeliveryMessagesService, () => {
  let repository: ReturnType<typeof mock<DeliveryMessagesRepository>>;
  let outbox: ReturnType<typeof mock<OutboxWriter>>;
  let service: DeliveryMessagesService;

  beforeEach(() => {
    repository = mock<DeliveryMessagesRepository>();
    outbox = mock<OutboxWriter>();

    service = new DeliveryMessagesService(
      repository,
      mock<OrganizationLockService>(),
      outbox
    );

    repository.findBrokerThread.mockResolvedValue({
      ...thread,
      ...heldBy(DRIVER_ID),
    });

    repository.findDriverThread.mockResolvedValue({
      requestId: REQUEST_ID,
      assignment: { state: "accepted", matchedUserId: DRIVER_ID },
      thread,
      cancelledAssignmentId: null,
    });

    repository.insert.mockResolvedValue({ id: "message-1" });
    repository.listPage.mockResolvedValue([]);
    repository.findSeenMessageId.mockResolvedValue(null);

    repository.findThreadContext.mockResolvedValue({
      loadNumber: "CRF-1",
      organizationName: "Cedar Ridge",
      driverName: "Driver Dan",
    });
  });

  describe("broker access", () => {
    it("hides deliveries outside the active organization", async () => {
      repository.findBrokerThread.mockReset();

      await expect(
        service.listForBroker(ORG_ID, BROKER_ID, DELIVERY_ID, { limit: 50 })
      ).rejects.toBeInstanceOf(DeliveryNotFoundException);
    });

    it("compares the broker's Seen marker with the current driver's reads only", async () => {
      await service.listForBroker(ORG_ID, BROKER_ID, DELIVERY_ID, {
        limit: 50,
      });

      expect(repository.findSeenMessageId).toHaveBeenCalledWith(
        expect.objectContaining({ deliveryId: DELIVERY_ID }),
        BROKER_ID,
        { role: "driver", userId: DRIVER_ID }
      );
    });
  });

  describe("read-only threads", () => {
    it.each(["completed", "cancelled"] as const)(
      "rejects a broker message on a %s delivery",
      async (status) => {
        repository.findBrokerThread.mockResolvedValue({
          ...thread,
          status,
          ...heldBy(null),
        });

        await expect(
          service.sendAsBroker(ORG_ID, BROKER_ID, DELIVERY_ID, { body: "Hi" })
        ).rejects.toBeInstanceOf(DeliveryChatClosedException);

        expect(repository.insert).not.toHaveBeenCalled();
      }
    );

    it("lets the driver read a completed delivery's history but not add to it", async () => {
      repository.findDriverThread.mockResolvedValue({
        requestId: REQUEST_ID,
        assignment: { state: "accepted", matchedUserId: DRIVER_ID },
        thread: { ...thread, status: "completed" },
        cancelledAssignmentId: null,
      });

      await expect(
        service.listForDriver(DRIVER_ID, REQUEST_ID, { limit: 50 })
      ).resolves.toMatchObject({ canSend: false });

      await expect(
        service.sendAsDriver(DRIVER_ID, REQUEST_ID, { body: "Delivered" })
      ).rejects.toBeInstanceOf(DeliveryChatClosedException);

      expect(repository.insert).not.toHaveBeenCalled();
    });

    it("lets the driver a cancellation released read the chat but not add to it", async () => {
      repository.findDriverThread.mockResolvedValue({
        requestId: REQUEST_ID,
        assignment: { state: "revoked", matchedUserId: DRIVER_ID },
        thread: { ...thread, status: "cancelled" },
        cancelledAssignmentId: REQUEST_ID,
      });

      await expect(
        service.listForDriver(DRIVER_ID, REQUEST_ID, { limit: 50 })
      ).resolves.toMatchObject({ canSend: false });

      await expect(
        service.sendAsDriver(DRIVER_ID, REQUEST_ID, { body: "Why?" })
      ).rejects.toBeInstanceOf(DeliveryChatClosedException);
    });
  });

  describe("driver access", () => {
    it.each([
      ["a revoked assignment", { state: "revoked", matchedUserId: DRIVER_ID }],
      [
        "a released assignment",
        { state: "cancelled", matchedUserId: DRIVER_ID },
      ],
      [
        "another driver's assignment",
        { state: "accepted", matchedUserId: "driver-2" },
      ],
    ] as const)("denies %s", async (_case, assignment) => {
      repository.findDriverThread.mockResolvedValue({
        requestId: REQUEST_ID,
        assignment,
        thread,
        cancelledAssignmentId: null,
      });

      await expect(
        service.sendAsDriver(DRIVER_ID, REQUEST_ID, { body: "Hello" })
      ).rejects.toBeInstanceOf(DriverAssignmentNotFoundException);

      await expect(
        service.listForDriver(DRIVER_ID, REQUEST_ID, { limit: 50 })
      ).rejects.toBeInstanceOf(DriverAssignmentNotFoundException);

      expect(repository.insert).not.toHaveBeenCalled();
    });

    it("denies a driver revoked before the delivery was cancelled", async () => {
      repository.findDriverThread.mockResolvedValue({
        requestId: REQUEST_ID,
        assignment: { state: "revoked", matchedUserId: DRIVER_ID },
        thread: { ...thread, status: "cancelled" },
        cancelledAssignmentId: null,
      });

      await expect(
        service.listForDriver(DRIVER_ID, REQUEST_ID, { limit: 50 })
      ).rejects.toBeInstanceOf(DriverAssignmentNotFoundException);
    });

    it("denies an unknown assignment", async () => {
      repository.findDriverThread.mockReset();

      await expect(
        service.markReadAsDriver(DRIVER_ID, REQUEST_ID, "message-1")
      ).rejects.toBeInstanceOf(DriverAssignmentNotFoundException);
    });
  });

  it("records a broker message for the driver holding the delivery", async () => {
    repository.insert.mockResolvedValue({ id: "message-9" });
    repository.findMessage.mockResolvedValue(message("message-9"));

    await service.sendAsBroker(ORG_ID, BROKER_ID, DELIVERY_ID, { body: "Hi" });

    expect(outbox.add).toHaveBeenCalledWith(
      "delivery.broker-message-sent",
      DELIVERY_ID,
      {
        version: 1,
        deliveryId: DELIVERY_ID,
        requestId: REQUEST_ID,
        actorId: BROKER_ID,
        sentAt: "2026-11-12T10:00:00.000Z",
      }
    );
  });

  it("records nothing for a driver before anyone holds the delivery", async () => {
    repository.findBrokerThread.mockResolvedValue({
      ...thread,
      ...heldBy(null),
    });

    repository.insert.mockResolvedValue({ id: "message-9" });
    repository.findMessage.mockResolvedValue(message("message-9"));

    await service.sendAsBroker(ORG_ID, BROKER_ID, DELIVERY_ID, { body: "Hi" });

    expect(outbox.add).not.toHaveBeenCalled();
  });

  it("stores the driver's message under their role and marks it read for them", async () => {
    repository.findMessage.mockResolvedValue(message("message-1", DRIVER_ID));

    const sent = await service.sendAsDriver(DRIVER_ID, REQUEST_ID, {
      body: "Running 20 minutes late",
    });

    expect(repository.insert).toHaveBeenCalledWith({
      organizationId: ORG_ID,
      deliveryId: DELIVERY_ID,
      senderId: DRIVER_ID,
      senderRole: "driver",
      body: "Running 20 minutes late",
    });

    expect(repository.advanceReadMarker).toHaveBeenCalledWith(
      thread,
      { userId: DRIVER_ID, role: "driver" },
      "message-1"
    );

    expect(sent).toMatchObject({ id: "message-1", sentByMe: true });
  });

  it("rejects a cursor from another thread instead of ending the history", async () => {
    await expect(
      service.listForBroker(ORG_ID, BROKER_ID, DELIVERY_ID, {
        cursor: { id: "foreign" },
        limit: 50,
      })
    ).rejects.toBeInstanceOf(DeliveryMessagesCursorInvalidException);

    expect(repository.listPage).not.toHaveBeenCalled();
  });

  it("rejects marking a message of another thread as read", async () => {
    await expect(
      service.markReadAsBroker(ORG_ID, BROKER_ID, DELIVERY_ID, "foreign")
    ).rejects.toBeInstanceOf(DeliveryMessageNotFoundException);

    expect(repository.advanceReadMarker).not.toHaveBeenCalled();
  });

  it("returns a cursor only when older messages remain", async () => {
    repository.listPage.mockResolvedValue([
      message("m3"),
      message("m2", DRIVER_ID),
      message("m1"),
    ]);

    const page = await service.listForBroker(ORG_ID, BROKER_ID, DELIVERY_ID, {
      limit: 2,
    });

    expect(
      page.data.map(({ id, sentByMe }) => ({ id, sentByMe }))
    ).toStrictEqual([
      { id: "m3", sentByMe: true },
      { id: "m2", sentByMe: false },
    ]);

    expect(page.nextCursor).toStrictEqual(expect.any(String));
    expect(page.canSend).toBeTruthy();

    repository.listPage.mockResolvedValue([message("m1")]);

    await expect(
      service.listForBroker(ORG_ID, BROKER_ID, DELIVERY_ID, { limit: 2 })
    ).resolves.toMatchObject({ nextCursor: null });
  });
});

describe("message body validation", () => {
  it("trims the body and rejects blank or oversized messages", () => {
    expect(sendDeliveryMessageSchema.parse({ body: "  Hi  " })).toStrictEqual({
      body: "Hi",
    });

    expect(
      sendDeliveryMessageSchema.safeParse({ body: " \n\t " }).success
    ).toBeFalsy();

    expect(
      sendDeliveryMessageSchema.safeParse({
        body: "x".repeat(MAX_DELIVERY_MESSAGE_LENGTH + 1),
      }).success
    ).toBeFalsy();
  });
});
