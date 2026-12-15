import { randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";
import { unzipSync } from "fflate";
import request from "supertest";

import {
  deliveryDocuments,
  deliveryStops,
  driverRequests,
  stopProofFiles,
  users,
} from "@/core/database/schemas";
import { ObjectStorage } from "@/core/storage/object-storage";

import { FakeObjectStorage } from "../../../helpers/fake-object-storage";
import { db } from "../../../helpers/test-database";
import { signUpAsRegularUser } from "../../helpers/auth-helper";
import { createDeliveriesHarness } from "../../helpers/deliveries-harness";
import {
  createForeignDelivery,
  requestUpload,
  storageKeyOf,
  uploadDocument,
} from "./documents.fixtures";

function documentsPath(deliveryId: string) {
  return `/api/v1/deliveries/${deliveryId}/documents`;
}

describe("broker delivery documents (e2e)", () => {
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

  function listDocuments(deliveryId: string, cookie = harness.brokerCookie) {
    return request(server())
      .get(documentsPath(deliveryId))
      .set("Cookie", cookie);
  }

  async function activityOf(deliveryId: string) {
    const response = await request(server())
      .get(`/api/v1/deliveries/${deliveryId}/activity`)
      .set("Cookie", harness.brokerCookie)
      .expect(200);

    return response.body.data;
  }

  it("uploads, lists, opens, edits and soft-deletes a document, recording activity", async () => {
    const delivery = await harness.createDelivery("DOC-1");

    const documentId = await uploadDocument(
      harness.app,
      storage,
      harness.brokerCookie,
      delivery.id,
      { displayName: "Rate con 1042.pdf" }
    );

    const [admin] = await db.select().from(users);

    const listed = await listDocuments(delivery.id).expect(200);

    expect(listed.body).toEqual({
      data: [
        {
          id: documentId,
          kind: "rate_confirmation",
          displayName: "Rate con 1042.pdf",
          contentType: "application/pdf",
          byteSize: 4096,
          visibleToDriver: false,
          uploadedAt: expect.any(String),
          uploadedBy: { id: admin?.id, name: admin?.name },
        },
      ],
    });

    const download = await request(server())
      .get(`${documentsPath(delivery.id)}/${documentId}/download-url`)
      .set("Cookie", harness.brokerCookie)
      .expect(200);

    expect(download.body).toEqual({
      url: `https://storage.test/download/${storageKeyOf(storage, documentId)}`,
      expiresAt: expect.any(String),
    });

    const edited = await request(server())
      .patch(`${documentsPath(delivery.id)}/${documentId}`)
      .set("Cookie", harness.brokerCookie)
      .send({
        displayName: "Signed BOL.pdf",
        kind: "bill_of_lading",
        visibleToDriver: true,
      })
      .expect(200);

    expect(edited.body).toMatchObject({
      displayName: "Signed BOL.pdf",
      kind: "bill_of_lading",
      visibleToDriver: true,
    });

    await request(server())
      .delete(`${documentsPath(delivery.id)}/${documentId}`)
      .set("Cookie", harness.brokerCookie)
      .expect(204);

    await listDocuments(delivery.id).expect(200).expect({ data: [] });

    await request(server())
      .get(`${documentsPath(delivery.id)}/${documentId}/download-url`)
      .set("Cookie", harness.brokerCookie)
      .expect(404);

    // The file stays in storage until the retention cleanup purges it.
    expect(storage.objects.has(storageKeyOf(storage, documentId))).toBe(true);

    expect(await activityOf(delivery.id)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          kind: "document",
          documentId,
          displayName: "Rate con 1042.pdf",
          documentKind: "rate_confirmation",
          action: "uploaded",
        }),
        expect.objectContaining({
          kind: "document",
          documentId,
          displayName: "Signed BOL.pdf",
          documentKind: "bill_of_lading",
          action: "deleted",
        }),
      ])
    );
  });

  it("rejects finalizing before the file is stored, and discards a mismatched file", async () => {
    const delivery = await harness.createDelivery("DOC-FINALIZE");

    const { documentId } = await requestUpload(
      harness.app,
      harness.brokerCookie,
      delivery.id
    );

    const finalizePath = `${documentsPath(delivery.id)}/${documentId}/finalize`;

    await request(server())
      .post(finalizePath)
      .set("Cookie", harness.brokerCookie)
      .expect(409);

    const key = storageKeyOf(storage, documentId);
    storage.put(key, { contentType: "text/html", byteSize: 4096 });

    await request(server())
      .post(finalizePath)
      .set("Cookie", harness.brokerCookie)
      .expect(409);

    expect(storage.objects.has(key)).toBe(false);
    await listDocuments(delivery.id).expect(200).expect({ data: [] });

    const [row] = await db
      .select({ status: deliveryDocuments.status })
      .from(deliveryDocuments)
      .where(eq(deliveryDocuments.id, documentId));

    expect(row?.status).toBe("pending");

    const activity = await activityOf(delivery.id);

    expect(
      activity.some((event: { kind: string }) => event.kind === "document")
    ).toBe(false);
  });

  it("refuses files of a type or size the API does not accept", async () => {
    const delivery = await harness.createDelivery("DOC-INVALID");

    await request(server())
      .post(documentsPath(delivery.id))
      .set("Cookie", harness.brokerCookie)
      .send({
        kind: "other",
        displayName: "drawing.svg",
        contentType: "image/svg+xml",
        byteSize: 100,
      })
      .expect(400);

    await request(server())
      .post(documentsPath(delivery.id))
      .set("Cookie", harness.brokerCookie)
      .send({
        kind: "other",
        displayName: "scan.pdf",
        contentType: "application/pdf",
        byteSize: 25 * 1024 * 1024 + 1,
      })
      .expect(400);

    expect(storage.uploadKeys).toEqual([]);
  });

  it("keeps documents inside their organization and delivery", async () => {
    const own = await harness.createDelivery("DOC-OWN");
    const sibling = await harness.createDelivery("DOC-SIBLING");

    const documentId = await uploadDocument(
      harness.app,
      storage,
      harness.brokerCookie,
      own.id
    );

    const [admin] = await db.select().from(users);
    const foreign = await createForeignDelivery(admin?.id ?? "");

    await listDocuments(foreign.id).expect(404);

    await request(server())
      .post(documentsPath(foreign.id))
      .set("Cookie", harness.brokerCookie)
      .send({
        kind: "other",
        displayName: "x.pdf",
        contentType: "application/pdf",
        byteSize: 10,
      })
      .expect(404);

    // A real document id under the wrong delivery looks missing.
    await request(server())
      .get(`${documentsPath(sibling.id)}/${documentId}/download-url`)
      .set("Cookie", harness.brokerCookie)
      .expect(404);

    await request(server())
      .delete(`${documentsPath(sibling.id)}/${documentId}`)
      .set("Cookie", harness.brokerCookie)
      .expect(404);
  });

  it("requires organization membership to read or upload", async () => {
    const delivery = await harness.createDelivery("DOC-PERMISSION");

    const outsiderCookie = await signUpAsRegularUser(
      harness.app,
      `${randomUUID()}@outsider.test`
    );

    await listDocuments(delivery.id, outsiderCookie).expect(403);

    await request(server())
      .post(documentsPath(delivery.id))
      .set("Cookie", outsiderCookie)
      .send({
        kind: "other",
        displayName: "x.pdf",
        contentType: "application/pdf",
        byteSize: 10,
      })
      .expect(403);

    expect(storage.uploadKeys).toEqual([]);
  });

  describe("archive", () => {
    function downloadArchive(
      deliveryId: string,
      cookie = harness.brokerCookie
    ) {
      return request(server())
        .get(`${documentsPath(deliveryId)}/archive`)
        .set("Cookie", cookie)
        .buffer(true)
        .parse((response, done) => {
          const chunks: Buffer[] = [];
          response.on("data", (chunk: Buffer) => chunks.push(chunk));
          response.on("end", () => done(null, Buffer.concat(chunks)));
        });
    }

    /** A proof photo the driver uploaded at the delivery's first stop. */
    async function addProofPhoto(deliveryId: string) {
      const [admin] = await db.select().from(users);

      const [stop] = await db
        .select()
        .from(deliveryStops)
        .where(eq(deliveryStops.deliveryId, deliveryId))
        .orderBy(deliveryStops.position);

      if (!(admin && stop)) {
        throw new Error("Missing proof fixture");
      }

      const [assignment] = await db
        .insert(driverRequests)
        .values({
          deliveryId,
          email: admin.email,
          matchedUserId: admin.id,
          acceptedBy: admin.id,
          acceptedAt: new Date(),
          senderId: admin.id,
          state: "accepted",
        })
        .returning();

      const objectKey = `proof-of-delivery/${deliveryId}/${stop.id}/${randomUUID()}.jpg`;
      storage.put(objectKey, { byteSize: 64, contentType: "image/jpeg" });

      await db.insert(stopProofFiles).values({
        id: randomUUID(),
        stopId: stop.id,
        deliveryId,
        requestId: assignment?.id ?? "",
        kind: "bol_photo",
        contentType: "image/jpeg",
        byteSize: 64,
        objectKey,
        status: "uploaded",
        uploadedBy: admin.id,
        uploadedAt: new Date(),
      });
    }

    it("zips every uploaded document and proof photo under unique names", async () => {
      const delivery = await harness.createDelivery("DOC-ARCHIVE");

      await uploadDocument(
        harness.app,
        storage,
        harness.brokerCookie,
        delivery.id,
        {
          displayName: "BOL.pdf",
        }
      );

      await uploadDocument(
        harness.app,
        storage,
        harness.brokerCookie,
        delivery.id,
        {
          displayName: "BOL.pdf",
        }
      );

      const removed = await uploadDocument(
        harness.app,
        storage,
        harness.brokerCookie,
        delivery.id,
        { displayName: "Old invoice.pdf" }
      );

      await request(server())
        .delete(`${documentsPath(delivery.id)}/${removed}`)
        .set("Cookie", harness.brokerCookie)
        .expect(204);

      await addProofPhoto(delivery.id);

      const response = await downloadArchive(delivery.id).expect(200);

      expect(response.headers["content-type"]).toBe("application/zip");

      expect(response.headers["content-disposition"]).toContain(
        'attachment; filename="DOC-ARCHIVE documents.zip"'
      );

      const entries = Object.keys(unzipSync(new Uint8Array(response.body)));

      expect(entries).toStrictEqual([
        "documents/BOL.pdf",
        "documents/BOL (2).pdf",
        expect.stringMatching(/^proof\/Stop 1[^/]*\/Bill of lading\.jpg$/u),
      ]);
    });

    it("answers 409 when there is nothing to download", async () => {
      const delivery = await harness.createDelivery("DOC-ARCHIVE-EMPTY");

      await downloadArchive(delivery.id).expect(409);
    });

    it("hides another organization's delivery and refuses outsiders", async () => {
      const [admin] = await db.select().from(users);
      const foreign = await createForeignDelivery(admin?.id ?? "");

      await downloadArchive(foreign.id).expect(404);

      const delivery = await harness.createDelivery("DOC-ARCHIVE-PERMISSION");

      const outsiderCookie = await signUpAsRegularUser(
        harness.app,
        `${randomUUID()}@outsider.test`
      );

      await downloadArchive(delivery.id, outsiderCookie).expect(403);
    });
  });
});
