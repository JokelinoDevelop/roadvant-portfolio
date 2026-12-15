import type { INestApplication } from "@nestjs/common";
import { eq } from "drizzle-orm";
import request from "supertest";
import { vi } from "vitest";

import type { SmsSender } from "@/auth/sms/sms-sender";
import { users } from "@/core/database/schemas";

import { db } from "../../helpers/test-database";
import { createE2eApp } from "../helpers/app-harness";
import { signUpAsRegularUser } from "../helpers/auth-helper";
import { resetE2eState } from "../helpers/reset-state";

const PHONE = "+14155550123";

const sendVerificationCode = vi.hoisted(() =>
  vi.fn<SmsSender["sendVerificationCode"]>().mockResolvedValue()
);

vi.mock(import("@/auth/sms/logging-sms-sender"), () => ({
  createLoggingSmsSender: () => ({ sendVerificationCode }),
}));

function issuedCode(phoneNumber: string) {
  const message = sendVerificationCode.mock.lastCall;

  if (!message || message[0] !== phoneNumber) {
    throw new Error("No verification code was sent to the requested number");
  }

  return message[1];
}

async function readPhone(email: string) {
  const [user] = await db
    .select({
      phoneNumber: users.phoneNumber,
      phoneNumberVerified: users.phoneNumberVerified,
    })
    .from(users)
    .where(eq(users.email, email));

  return user;
}

describe("phone verification (e2e)", () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createE2eApp();
  });

  beforeEach(async () => {
    sendVerificationCode.mockClear();
    await resetE2eState(app);
  });

  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  function sendCode(cookie: string | null, phoneNumber = PHONE) {
    const call = http().post("/api/auth/phone-number/send-otp");

    return (cookie ? call.set("Cookie", cookie) : call).send({ phoneNumber });
  }

  function verify(
    cookie: string | null,
    body: { code: string; phoneNumber?: string; updatePhoneNumber?: boolean }
  ) {
    const call = http().post("/api/auth/phone-number/verify");

    return (cookie ? call.set("Cookie", cookie) : call).send({
      phoneNumber: PHONE,
      ...body,
    });
  }

  it("sends a code and verifies the signed-in user's number", async () => {
    const cookie = await signUpAsRegularUser(app, "phone@roadvant.test");

    await sendCode(cookie).expect(200);

    await verify(cookie, {
      code: issuedCode(PHONE),
      updatePhoneNumber: true,
    }).expect(200);

    await expect(readPhone("phone@roadvant.test")).resolves.toStrictEqual({
      phoneNumber: PHONE,
      phoneNumberVerified: true,
    });
  });

  it("rejects a phone number at sign-up and leaves it available to its owner", async () => {
    await http()
      .post("/api/auth/sign-up/email")
      .send({
        email: "squatter@roadvant.test",
        name: "Squatter",
        password: "Password123!",
        phoneNumber: PHONE,
      })
      .expect(400);

    await expect(readPhone("squatter@roadvant.test")).resolves.toBeUndefined();

    const owner = await signUpAsRegularUser(app, "owner-phone@roadvant.test");
    await sendCode(owner).expect(200);

    await verify(owner, {
      code: issuedCode(PHONE),
      updatePhoneNumber: true,
    }).expect(200);
  });

  it("rejects a wrong code and leaves the user unchanged", async () => {
    const cookie = await signUpAsRegularUser(app, "wrong@roadvant.test");
    await sendCode(cookie).expect(200);

    const issued = issuedCode(PHONE);
    const wrong = issued === "000000" ? "111111" : "000000";

    await verify(cookie, { code: wrong, updatePhoneNumber: true }).expect(400);

    await expect(readPhone("wrong@roadvant.test")).resolves.toStrictEqual({
      phoneNumber: null,
      phoneNumberVerified: false,
    });
  });

  it("rejects a number already verified by another user", async () => {
    const first = await signUpAsRegularUser(app, "first@roadvant.test");
    await sendCode(first).expect(200);

    await verify(first, {
      code: issuedCode(PHONE),
      updatePhoneNumber: true,
    }).expect(200);

    const second = await signUpAsRegularUser(app, "second@roadvant.test");
    await sendCode(second).expect(200);

    await verify(second, {
      code: issuedCode(PHONE),
      updatePhoneNumber: true,
    }).expect(400);

    await expect(readPhone("second@roadvant.test")).resolves.toStrictEqual({
      phoneNumber: null,
      phoneNumberVerified: false,
    });
  });

  it("refuses sends without a session and rejects malformed numbers", async () => {
    await sendCode(null).expect(401);

    const cookie = await signUpAsRegularUser(app, "format@roadvant.test");
    await sendCode(cookie, "4155550123").expect(400);
  });

  it("never signs anyone in by phone", async () => {
    const cookie = await signUpAsRegularUser(app, "owner@roadvant.test");
    await sendCode(cookie).expect(200);

    await verify(cookie, {
      code: issuedCode(PHONE),
      updatePhoneNumber: true,
    }).expect(200);

    // A verify without updatePhoneNumber would otherwise create a session
    // for whoever owns the number.
    await sendCode(cookie).expect(200);
    const signIn = await verify(null, { code: issuedCode(PHONE) });

    expect(signIn.status).toBe(401);
    expect(signIn.headers["set-cookie"]).toBeUndefined();

    await http()
      .post("/api/auth/sign-in/phone-number")
      .send({ password: "Password123!", phoneNumber: PHONE })
      .expect(404);
  });
});
