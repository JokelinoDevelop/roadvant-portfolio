import { eq } from "drizzle-orm";
import request from "supertest";

import { pushTokens, users } from "@/core/database/schemas";

import { db } from "../../helpers/test-database";
import { createDeliveriesHarness } from "../helpers/deliveries-harness";

const TOKEN = "ExponentPushToken[shared-phone]";

async function holderOf(token: string) {
  const rows = await db
    .select({ email: users.email })
    .from(pushTokens)
    .innerJoin(users, eq(users.id, pushTokens.userId))
    .where(eq(pushTokens.token, token));

  return rows.map((row) => row.email);
}

describe("driver push token routes (e2e)", () => {
  let harness: Awaited<ReturnType<typeof createDeliveriesHarness>>;

  beforeAll(async () => {
    harness = await createDeliveriesHarness();
  });

  beforeEach(async () => {
    await harness.reset();
  });

  afterAll(async () => {
    await harness.app.close();
  });

  const server = () => harness.app.getHttpServer();

  function register(cookie: string, token = TOKEN) {
    return request(server())
      .put("/api/v1/driver/push-tokens")
      .set("Cookie", cookie)
      .send({ token, platform: "ios" });
  }

  it("rejects registering a token without a session", async () => {
    await request(server())
      .put("/api/v1/driver/push-tokens")
      .send({ token: TOKEN, platform: "ios" })
      .expect(401);
  });

  it("rejects a value that is not an Expo push token", async () => {
    const driver = await harness.verifiedDriver("push-invalid@roadvant.test");

    await register(driver, "not-a-token").expect(400);
  });

  it("registers a phone once however often it refreshes", async () => {
    const driver = await harness.verifiedDriver("push-refresh@roadvant.test");

    await register(driver).expect(204);
    await register(driver).expect(204);

    expect(await holderOf(TOKEN)).toEqual(["push-refresh@roadvant.test"]);
  });

  it("moves a shared phone to the driver who signed in last", async () => {
    const first = await harness.verifiedDriver("push-first@roadvant.test");
    const second = await harness.verifiedDriver("push-second@roadvant.test");

    await register(first).expect(204);
    await register(second).expect(204);

    expect(await holderOf(TOKEN)).toEqual(["push-second@roadvant.test"]);
  });

  it("stops pushing to a phone once its driver signs out", async () => {
    const driver = await harness.verifiedDriver("push-signout@roadvant.test");

    await register(driver).expect(204);

    await request(server())
      .post("/api/auth/sign-out")
      .set("Cookie", driver)
      .set("Origin", "http://localhost:5173")
      .expect(200);

    expect(await holderOf(TOKEN)).toEqual([]);
  });
});
