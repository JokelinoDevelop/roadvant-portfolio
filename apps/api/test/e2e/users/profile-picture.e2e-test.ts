import type { INestApplication } from "@nestjs/common";
import { eq } from "drizzle-orm";
import request from "supertest";
import { z } from "zod";

import { users } from "@/core/database/schemas";
import { ObjectStorage } from "@/core/storage/object-storage";

import { FakeObjectStorage } from "../../helpers/fake-object-storage";
import { db } from "../../helpers/test-database";
import { createE2eApp } from "../helpers/app-harness";
import { signUpAsRegularUser } from "../helpers/auth-helper";
import { resetE2eState } from "../helpers/reset-state";

const EMAIL = "picture-owner@roadvant.test";
const JPEG = { contentType: "image/jpeg", byteSize: 40_000 };

/** The path of an absolute picture URL, as supertest requests it. */
function pathOf(image: string) {
  return new URL(image).pathname;
}

const uploadResponseSchema = z.object({
  pictureId: z.uuid(),
  upload: z.object({ url: z.string(), expiresAt: z.string() }),
});

describe("profile picture (e2e)", () => {
  const storage = new FakeObjectStorage();
  let app: INestApplication;
  let cookie: string;

  beforeAll(async () => {
    app = await createE2eApp((builder) => {
      builder.overrideProvider(ObjectStorage).useValue(storage);
    });
  });

  beforeEach(async () => {
    storage.clear();
    await resetE2eState(app);
    cookie = await signUpAsRegularUser(app, EMAIL);
  });

  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  /** Request a link and store the object, as the client's presigned PUT would. */
  async function upload(stored = JPEG) {
    const response = await http()
      .post("/api/v1/me/profile-picture/uploads")
      .set("Cookie", cookie)
      .send(JPEG)
      .expect(200);

    const { pictureId } = uploadResponseSchema.parse(response.body);
    const objectKey = z.string().parse(storage.uploadKeys.at(-1));

    storage.put(objectKey, stored);

    return { pictureId, objectKey };
  }

  function save(pictureId: string) {
    return http()
      .put("/api/v1/me/profile-picture")
      .set("Cookie", cookie)
      .send({ pictureId });
  }

  async function storedImage() {
    const [user] = await db
      .select({ image: users.image })
      .from(users)
      .where(eq(users.email, EMAIL));

    return user?.image;
  }

  it("saves an uploaded picture and redirects its address to storage", async () => {
    const { pictureId, objectKey } = await upload();

    const saved = await save(pictureId).expect(200);
    const image = z.url().parse(saved.body.image);

    await expect(storedImage()).resolves.toBe(image);

    const session = await http()
      .get("/api/auth/get-session")
      .set("Cookie", cookie)
      .expect(200);

    expect(session.body.user.image).toBe(image);

    // Image elements carry no session, so the address works without one.
    const opened = await http().get(pathOf(image)).expect(302);

    expect(opened.headers.location).toBe(
      `https://storage.test/download/${objectKey}`
    );

    expect(opened.headers["cache-control"]).toMatch(/^private, max-age=\d+$/u);
    expect(opened.headers["cross-origin-resource-policy"]).toBe("cross-origin");
  });

  it("replaces the previous picture and deletes it and abandoned uploads", async () => {
    const first = await upload();
    const firstSaved = await save(first.pictureId);
    const firstImage = z.string().parse(firstSaved.body.image);
    // Uploaded but never saved.
    await upload();
    const second = await upload();

    await save(second.pictureId).expect(200);

    expect([...storage.objects.keys()]).toStrictEqual([second.objectKey]);
    const replaced = await http().get(pathOf(firstImage)).expect(404);

    expect(replaced.headers["cache-control"]).toBeUndefined();
  });

  it("keeps the new picture when deleting replaced files fails", async () => {
    const first = await upload();
    await save(first.pictureId).expect(200);
    const second = await upload();
    storage.failDeletes = true;

    const saved = await save(second.pictureId).expect(200);

    await expect(storedImage()).resolves.toBe(saved.body.image);
  });

  it("rejects saving before the upload reached storage", async () => {
    const response = await http()
      .post("/api/v1/me/profile-picture/uploads")
      .set("Cookie", cookie)
      .send(JPEG)
      .expect(200);

    const { pictureId } = uploadResponseSchema.parse(response.body);

    await save(pictureId).expect(409);
    await expect(storedImage()).resolves.toBeNull();
  });

  it("discards a stored object that is not an accepted image", async () => {
    const { pictureId, objectKey } = await upload({
      contentType: "image/png",
      byteSize: JPEG.byteSize,
    });

    await save(pictureId).expect(409);

    expect(storage.objects.has(objectKey)).toBe(false);
    await expect(storedImage()).resolves.toBeNull();
  });

  it("removes the picture and its files", async () => {
    const { pictureId } = await upload();
    const saved = await save(pictureId);
    const image = z.string().parse(saved.body.image);

    await http()
      .delete("/api/v1/me/profile-picture")
      .set("Cookie", cookie)
      .expect(204);

    await expect(storedImage()).resolves.toBeNull();
    expect(storage.objects.size).toBe(0);
    await http().get(pathOf(image)).expect(404);
  });

  it("never saves another user's upload", async () => {
    const { pictureId } = await upload();
    cookie = await signUpAsRegularUser(app, "someone-else@roadvant.test");

    await save(pictureId).expect(409);
  });

  it("refuses a picture URL of the user's choosing", async () => {
    await http()
      .post("/api/auth/update-user")
      .set("Cookie", cookie)
      .send({ image: "https://images.test/elsewhere.jpg" })
      .expect(400);

    await http()
      .post("/api/auth/update-user")
      .set("Cookie", cookie)
      .send({ name: "Renamed Owner" })
      .expect(200);

    await expect(storedImage()).resolves.toBeNull();
  });

  it("never leaves the picture without its file when two saves race", async () => {
    const first = await upload();
    const second = await upload();

    // One may lose its file to the other's cleanup and be asked to upload again.
    const responses = await Promise.all([
      save(first.pictureId),
      save(second.pictureId),
    ]);

    expect(responses.map(({ status }) => status)).toContain(200);

    const image = z.url().parse(await storedImage());
    const opened = await http().get(pathOf(image)).expect(302);

    const keptKey = z
      .string()
      .parse(opened.headers.location)
      .replace("https://storage.test/download/", "");

    expect([...storage.objects.keys()]).toStrictEqual([keptKey]);
  });

  it("validates uploads and requires a session", async () => {
    await http()
      .post("/api/v1/me/profile-picture/uploads")
      .set("Cookie", cookie)
      .send({ contentType: "image/png", byteSize: 10 * 1024 * 1024 })
      .expect(400);

    await http()
      .post("/api/v1/me/profile-picture/uploads")
      .send(JPEG)
      .expect(401);
  });
});
