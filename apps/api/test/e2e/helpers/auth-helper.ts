import type { INestApplication } from "@nestjs/common";
import { desc, eq } from "drizzle-orm";
import request from "supertest";
import type { Response } from "supertest";

import { verifications } from "@/core/database/schemas";

import { db } from "../../helpers/test-database";
import {
  TEST_ADMIN_EMAIL,
  TEST_ADMIN_PASSWORD,
} from "../../helpers/test-environment";

/** Raw text and content type, which a parsed `body` hides for non-JSON replies. */
function describeResponse(response: Response) {
  return `${response.headers["content-type"] ?? "no content type"}: ${response.text || "<empty>"}`;
}

export function readSessionCookie(response: Response): string {
  const setCookie = response.headers["set-cookie"];
  let cookies: string[] = [];

  if (Array.isArray(setCookie)) {
    cookies = setCookie;
  } else if (setCookie) {
    cookies = [setCookie];
  }

  if (cookies.length === 0) {
    throw new Error("Authentication returned no session cookie");
  }

  return cookies.map((cookie) => cookie.split(";", 1)[0]).join("; ");
}

export async function signInAsInitialAdmin(
  app: INestApplication
): Promise<string> {
  const response = await request(app.getHttpServer())
    .post("/api/auth/sign-in/email")
    .send({
      email: TEST_ADMIN_EMAIL,
      password: TEST_ADMIN_PASSWORD,
    });

  if (response.status !== 200) {
    throw new Error(
      `Initial admin sign-in failed (${response.status}) ${describeResponse(response)}`
    );
  }

  return readSessionCookie(response);
}

export async function signUpAsRegularUser(
  app: INestApplication,
  email = "regular-user@roadvant.test"
): Promise<string> {
  const response = await request(app.getHttpServer())
    .post("/api/auth/sign-up/email")
    .send({
      email,
      name: "Regular User",
      password: "Password123!",
    });

  if (response.status !== 200) {
    throw new Error(
      `Regular user sign-up failed (${response.status}) ${describeResponse(response)}`
    );
  }

  return readSessionCookie(response);
}

/**
 * Verifies the user's email through the same OTP requests the apps send,
 * reading the code from where Better Auth stores it instead of the inbox.
 */
export async function verifyEmailWithCode(
  app: INestApplication,
  email: string
): Promise<void> {
  await request(app.getHttpServer())
    .post("/api/auth/email-otp/send-verification-otp")
    .send({ email, type: "email-verification" })
    .expect(200);

  const [verification] = await db
    .select({ value: verifications.value })
    .from(verifications)
    // Better Auth keys the code by the lowercased address.
    .where(
      eq(
        verifications.identifier,
        `email-verification-otp-${email.toLowerCase()}`
      )
    )
    .orderBy(desc(verifications.createdAt))
    .limit(1);

  // Stored as `<otp>:<attempts>`.
  const otp = verification?.value.split(":", 1)[0];

  if (!otp) {
    throw new Error(`No verification code was stored for ${email}`);
  }

  await request(app.getHttpServer())
    .post("/api/auth/email-otp/verify-email")
    .send({ email, otp })
    .expect(200);
}

export async function signUpAsVerifiedUser(
  app: INestApplication,
  email: string
): Promise<string> {
  const cookie = await signUpAsRegularUser(app, email);

  await verifyEmailWithCode(app, email);

  return cookie;
}

export async function signInAsRegularUser(
  app: INestApplication,
  email: string
): Promise<string> {
  const response = await request(app.getHttpServer())
    .post("/api/auth/sign-in/email")
    .send({ email, password: "Password123!" });

  if (response.status !== 200) {
    throw new Error(
      `Regular user sign-in failed (${response.status}) ${describeResponse(response)}`
    );
  }

  return readSessionCookie(response);
}
