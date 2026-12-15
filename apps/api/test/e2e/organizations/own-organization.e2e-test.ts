import type { INestApplication } from "@nestjs/common";
import { eq } from "drizzle-orm";
import request from "supertest";
import { vi } from "vitest";

import { members, organizations, users } from "@/core/database/schemas";

import { db } from "../../helpers/test-database";
import { createAdminOrganization } from "../helpers/admin-organization";
import { createE2eApp } from "../helpers/app-harness";
import {
  readSessionCookie,
  signUpAsRegularUser,
  signUpAsVerifiedUser,
} from "../helpers/auth-helper";
import { resetE2eState } from "../helpers/reset-state";

async function findUserId(email: string) {
  const [user] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, email));

  if (!user) {
    throw new Error("User fixture was not created");
  }

  return user.id;
}

/**
 * Signs up through Better Auth's real Google callback. Only Google's token
 * endpoint is answered locally; the ID token it returns carries the profile,
 * including Google's `email_verified` claim.
 */
async function signUpWithGoogle(app: INestApplication, email: string) {
  const start = await request(app.getHttpServer())
    .post("/api/auth/sign-in/social")
    .send({ callbackURL: "http://localhost:5173/", provider: "google" })
    .expect(200);

  const state = new URL(start.body.url).searchParams.get("state");
  const stateCookie = readSessionCookie(start);

  const idToken = [
    { alg: "none", typ: "JWT" },
    {
      aud: "e2e-google-client",
      email,
      email_verified: true,
      iss: "https://accounts.google.com",
      name: "Google Founder",
      sub: "google-founder",
    },
  ]
    .map((part) => Buffer.from(JSON.stringify(part)).toString("base64url"))
    .join(".")
    .concat(".");

  const realFetch = globalThis.fetch;

  const tokenEndpoint = vi
    .spyOn(globalThis, "fetch")
    .mockImplementation((input, init) =>
      new Request(input, init).url.startsWith(
        "https://oauth2.googleapis.com/token"
      )
        ? Promise.resolve(
            Response.json({
              access_token: "google-access-token",
              expires_in: 3600,
              id_token: idToken,
              token_type: "Bearer",
            })
          )
        : realFetch(input, init)
    );

  try {
    const callback = await request(app.getHttpServer())
      .get("/api/auth/callback/google")
      .query({ code: "google-code", state })
      .set("Cookie", stateCookie)
      .expect(302);

    return readSessionCookie(callback);
  } finally {
    tokenEndpoint.mockRestore();
  }
}

function findMemberships(userId: string) {
  return db
    .select({
      organizationId: members.organizationId,
      role: members.role,
    })
    .from(members)
    .where(eq(members.userId, userId));
}

describe("POST /organizations/own (e2e)", () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createE2eApp();
  });

  beforeEach(async () => {
    await resetE2eState(app);
  });

  afterAll(async () => {
    await app.close();
  });

  function createOwnOrganization(
    cookie: string,
    body: { name: string; timeZone: string }
  ) {
    return request(app.getHttpServer())
      .post("/api/v1/organizations/own")
      .set("Cookie", cookie)
      .send(body);
  }

  it("rejects a caller without a session", async () => {
    await request(app.getHttpServer())
      .post("/api/v1/organizations/own")
      .send({ name: "Northstar Freight", timeZone: "America/Denver" })
      .expect(401);
  });

  it("refuses a user who has not verified their email", async () => {
    const email = "founder@roadvant.test";
    const cookie = await signUpAsRegularUser(app, email);

    const response = await createOwnOrganization(cookie, {
      name: "Northstar Freight",
      timeZone: "America/Denver",
    }).expect(403);

    expect(response.body.message).toBe(
      "Verify your email address before creating an organization."
    );

    await expect(db.select().from(organizations)).resolves.toEqual([]);
  });

  it("opens an organization for a user who signed up with Google", async () => {
    const email = "google-founder@roadvant.test";
    const cookie = await signUpWithGoogle(app, email);

    await createOwnOrganization(cookie, {
      name: "Northstar Freight",
      timeZone: "America/Denver",
    }).expect(201);

    await expect(
      findMemberships(await findUserId(email))
    ).resolves.toMatchObject([{ role: "owner" }]);
  });

  it("makes a new user the owner of an organization in the sent zone", async () => {
    const email = "founder@roadvant.test";
    const cookie = await signUpAsVerifiedUser(app, email);

    const response = await createOwnOrganization(cookie, {
      name: "Northstar Freight",
      timeZone: "America/Denver",
    }).expect(201);

    expect(response.body).toMatchObject({
      name: "Northstar Freight",
      slug: "northstar-freight",
    });

    const [organization] = await db
      .select({ timeZone: organizations.timeZone })
      .from(organizations)
      .where(eq(organizations.id, response.body.id));

    expect(organization?.timeZone).toBe("America/Denver");

    await expect(findMemberships(await findUserId(email))).resolves.toEqual([
      { organizationId: response.body.id, role: "owner" },
    ]);
  });

  it("refuses a second organization", async () => {
    const email = "founder@roadvant.test";
    const cookie = await signUpAsVerifiedUser(app, email);
    const body = { name: "Northstar Freight", timeZone: "America/Denver" };

    await createOwnOrganization(cookie, body).expect(201);

    const second = await createOwnOrganization(cookie, body).expect(409);

    expect(second.body.message).toBe("You already belong to an organization.");

    await expect(
      findMemberships(await findUserId(email))
    ).resolves.toHaveLength(1);
  });

  it("opens one organization when two are requested at once", async () => {
    const email = "founder@roadvant.test";
    const cookie = await signUpAsVerifiedUser(app, email);

    // Different names, so only the membership rule can refuse one of them.
    const responses = await Promise.all([
      createOwnOrganization(cookie, {
        name: "Northstar Freight",
        timeZone: "America/Denver",
      }),
      createOwnOrganization(cookie, {
        name: "Southwind Logistics",
        timeZone: "America/Denver",
      }),
    ]);

    expect(responses.map(({ status }) => status).toSorted()).toStrictEqual([
      201, 409,
    ]);

    await expect(
      findMemberships(await findUserId(email))
    ).resolves.toHaveLength(1);

    await expect(db.select().from(organizations)).resolves.toHaveLength(1);
  });

  it("refuses a user who already belongs to another organization", async () => {
    const { organizationId } = await createAdminOrganization(app, "existing");
    const email = "teammate@roadvant.test";
    const cookie = await signUpAsVerifiedUser(app, email);
    const userId = await findUserId(email);

    await db
      .insert(members)
      .values({ organizationId, role: "dispatcher", userId });

    await createOwnOrganization(cookie, {
      name: "Side Project",
      timeZone: "America/Denver",
    }).expect(409);

    await expect(findMemberships(userId)).resolves.toEqual([
      { organizationId, role: "dispatcher" },
    ]);
  });

  it("rejects a zone that is not IANA", async () => {
    const email = "founder@roadvant.test";
    const cookie = await signUpAsVerifiedUser(app, email);

    await createOwnOrganization(cookie, {
      name: "Northstar Freight",
      timeZone: "Mars/Olympus_Mons",
    }).expect(400);

    await expect(findMemberships(await findUserId(email))).resolves.toEqual([]);
  });

  it("gives two companies with the same name different slugs", async () => {
    const firstCookie = await signUpAsVerifiedUser(app, "first@roadvant.test");

    const secondCookie = await signUpAsVerifiedUser(
      app,
      "second@roadvant.test"
    );

    const body = { name: "Northstar Freight", timeZone: "America/Denver" };

    const first = await createOwnOrganization(firstCookie, body).expect(201);
    const second = await createOwnOrganization(secondCookie, body).expect(201);

    expect(first.body.slug).toBe("northstar-freight");
    expect(second.body.slug).toBe("northstar-freight-2");
  });
});
