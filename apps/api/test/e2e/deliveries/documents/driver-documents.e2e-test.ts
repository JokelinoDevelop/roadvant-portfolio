import { randomUUID } from "node:crypto";

import request from "supertest";

import { ObjectStorage } from "@/core/storage/object-storage";

import { FakeObjectStorage } from "../../../helpers/fake-object-storage";
import { createDeliveriesHarness } from "../../helpers/deliveries-harness";
import { acceptForDriver, uploadDocument } from "./documents.fixtures";

describe("driver delivery documents (e2e)", () => {
  const storage = new FakeObjectStorage();
  let harness: Awaited<ReturnType<typeof createDeliveriesHarness>>;

  beforeAll(async () => {
    harness = await createDeliveriesHarness((builder) => {
      builder.overrideProvider(ObjectStorage).useValue(storage);
    });
  });

  beforeEach(async () => {
    storage.clear();
    await harness.reset();
  });

  afterAll(async () => {
    await harness.app.close();
  });

  const server = () => harness.app.getHttpServer();

  async function shareDocument(deliveryId: string, displayName: string) {
    const documentId = await uploadDocument(
      harness.app,
      storage,
      harness.brokerCookie,
      deliveryId,
      { displayName }
    );

    await request(server())
      .patch(`/api/v1/deliveries/${deliveryId}/documents/${documentId}`)
      .set("Cookie", harness.brokerCookie)
      .send({ visibleToDriver: true })
      .expect(200);

    return documentId;
  }

  it("shows the assigned driver only the documents shared with them", async () => {
    const delivery = await harness.createDelivery("DRV-DOC-1");
    const email = `${randomUUID()}@driver.test`;
    const driverCookie = await harness.verifiedDriver(email);
    const requestId = await acceptForDriver(delivery.id, email);

    const sharedId = await shareDocument(delivery.id, "BOL.pdf");

    const hiddenId = await uploadDocument(
      harness.app,
      storage,
      harness.brokerCookie,
      delivery.id,
      { displayName: "Rate con.pdf" }
    );

    const listed = await request(server())
      .get(`/api/v1/driver/deliveries/${requestId}/documents`)
      .set("Cookie", driverCookie)
      .expect(200);

    expect(listed.body).toEqual({
      data: [
        {
          id: sharedId,
          kind: "rate_confirmation",
          displayName: "BOL.pdf",
          contentType: "application/pdf",
          byteSize: 4096,
          uploadedAt: expect.any(String),
        },
      ],
    });

    await request(server())
      .get(
        `/api/v1/driver/deliveries/${requestId}/documents/${sharedId}/download-url`
      )
      .set("Cookie", driverCookie)
      .expect(200);

    await request(server())
      .get(
        `/api/v1/driver/deliveries/${requestId}/documents/${hiddenId}/download-url`
      )
      .set("Cookie", driverCookie)
      .expect(404);
  });

  it("hides documents from drivers of other assignments and pending offers", async () => {
    const delivery = await harness.createDelivery("DRV-DOC-OWN");
    const otherDelivery = await harness.createDelivery("DRV-DOC-OTHER");
    const ownerEmail = `${randomUUID()}@driver.test`;
    await harness.verifiedDriver(ownerEmail);
    const requestId = await acceptForDriver(delivery.id, ownerEmail);
    const sharedId = await shareDocument(delivery.id, "BOL.pdf");

    const strangerEmail = `${randomUUID()}@driver.test`;
    const strangerCookie = await harness.verifiedDriver(strangerEmail);

    const strangerRequestId = await acceptForDriver(
      otherDelivery.id,
      strangerEmail
    );

    await request(server())
      .get(`/api/v1/driver/deliveries/${requestId}/documents`)
      .set("Cookie", strangerCookie)
      .expect(404);

    // The stranger's own assignment does not open another delivery's documents.
    await request(server())
      .get(
        `/api/v1/driver/deliveries/${strangerRequestId}/documents/${sharedId}/download-url`
      )
      .set("Cookie", strangerCookie)
      .expect(404);

    const offered = await harness.createDelivery("DRV-DOC-OFFER");
    await shareDocument(offered.id, "Offer rate con.pdf");
    const offerEmail = `${randomUUID()}@driver.test`;
    const offerCookie = await harness.verifiedDriver(offerEmail);
    const offer = await harness.send(offered.id, offerEmail);

    await request(server())
      .get(`/api/v1/driver/deliveries/${offer.body.request.id}/documents`)
      .set("Cookie", offerCookie)
      .expect(404);
  });
});
