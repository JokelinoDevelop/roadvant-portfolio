import { getQueueToken } from "@nestjs/bullmq";
import type { INestApplication } from "@nestjs/common";
import { sendOtpMail, sendResetPasswordMail } from "@roadvant/email";
import type { Queue } from "bullmq";
import { eq } from "drizzle-orm";
import request from "supertest";
import { vi } from "vitest";

import { AuthEmailProcessor } from "@/auth/auth-email.processor";
import { AUTH_EMAIL_QUEUE, AuthEmailQueue } from "@/auth/auth-email.queue";
import type { AuthEmailJob } from "@/auth/auth-email.queue";
import { DatabaseLifecycle } from "@/core/database/database.lifecycle";
import { verifications } from "@/core/database/schemas/auth.table";
import { RedisLifecycle } from "@/core/redis/redis.lifecycle";

import { db } from "../../helpers/test-database";
import { redis } from "../../helpers/test-redis";
import { createE2eApp } from "../helpers/app-harness";
import { signUpAsRegularUser } from "../helpers/auth-helper";
import { resetE2eState } from "../helpers/reset-state";

vi.mock(import("@roadvant/email"), async (importOriginal) => ({
  ...(await importOriginal()),
  sendOtpMail: vi.fn<typeof sendOtpMail>(),
  sendResetPasswordMail: vi.fn<typeof sendResetPasswordMail>(),
}));

describe("auth email queue (e2e)", () => {
  let app: INestApplication;
  let queue: Queue<AuthEmailJob>;
  let worker: AuthEmailProcessor["worker"];

  beforeAll(async () => {
    app = await createE2eApp();
    queue = app.get(getQueueToken(AUTH_EMAIL_QUEUE));
    ({ worker } = app.get(AuthEmailProcessor));
  });

  beforeEach(async () => {
    await resetE2eState(app);
    await signUpAsRegularUser(app, "auth-email@roadvant.test");
    vi.mocked(sendOtpMail).mockClear();
    vi.mocked(sendResetPasswordMail).mockClear();
  });

  afterAll(async () => {
    await app.close();
  });

  it("keeps the first app's email producer when another app shuts down", async () => {
    const secondApp = await createE2eApp((builder) => {
      // Both apps share these process-wide connections; only the first owns
      // closing them. Queue producers and workers belong to each Nest app.
      builder.overrideProvider(DatabaseLifecycle).useValue({});
      builder.overrideProvider(RedisLifecycle).useValue({});
    });

    await secondApp.close();
    await worker.pause();

    try {
      await request(app.getHttpServer())
        .post("/api/auth/email-otp/send-verification-otp")
        .send({ email: "auth-email@roadvant.test", type: "sign-in" })
        .expect(200);

      const waiting = await queue.getWaiting();
      expect(waiting).toHaveLength(1);

      expect(waiting[0]?.data).toMatchObject({
        kind: "otp",
        to: "auth-email@roadvant.test",
      });
    } finally {
      await worker.resume();
    }
  });

  it("bounds enqueue failure when Redis stops processing writes", async () => {
    await db.insert(verifications).values({
      identifier: "reset-password:paused-redis-token",
      value: "user-id",
      expiresAt: new Date(Date.now() + 60_000),
    });

    await worker.pause();

    try {
      await redis.call("CLIENT", "PAUSE", 6000, "WRITE");

      await expect(
        app
          .get(AuthEmailQueue)
          .enqueueResetPassword(
            "auth-email@roadvant.test",
            "https://example.test/reset/paused-redis-token",
            "paused-redis-token"
          )
      ).rejects.toThrow("Auth email enqueue failed");
    } finally {
      await redis.call("CLIENT", "UNPAUSE");
      await worker.resume();
    }
  });

  it("queues Better Auth's original sign-in OTP and sends it through the worker", async () => {
    let queuedOtp = "";
    await worker.pause();

    try {
      await request(app.getHttpServer())
        .post("/api/auth/email-otp/send-verification-otp")
        .send({ email: "auth-email@roadvant.test", type: "sign-in" })
        .expect(200);

      const waiting = await queue.getWaiting();
      expect(waiting).toHaveLength(1);

      const credential = waiting[0]?.data;

      if (credential?.kind !== "otp") {
        throw new Error("Expected an OTP job");
      }

      const [verification] = await db
        .select({ value: verifications.value })
        .from(verifications)
        .where(
          eq(verifications.identifier, "sign-in-otp-auth-email@roadvant.test")
        );

      expect(credential.otp).toMatch(/^\d{6}$/u);
      expect(verification?.value).toBe(`${credential.otp}:0`);
      queuedOtp = credential.otp;
      expect(sendOtpMail).not.toHaveBeenCalled();
    } finally {
      await worker.resume();
    }

    await vi.waitFor(
      () => {
        expect(sendOtpMail).toHaveBeenCalledExactlyOnceWith(
          "auth-email@roadvant.test",
          queuedOtp,
          "sign-in"
        );
      },
      { timeout: 5000 }
    );
  });

  it("queues Better Auth's original reset link and sends it through the worker", async () => {
    let queuedUrl = "";
    await worker.pause();

    try {
      await request(app.getHttpServer())
        .post("/api/auth/request-password-reset")
        .send({ email: "auth-email@roadvant.test" })
        .expect(200);

      const waiting = await queue.getWaiting();
      expect(waiting).toHaveLength(1);

      const credential = waiting[0]?.data;

      if (credential?.kind !== "reset-password") {
        throw new Error("Expected a reset-password job");
      }

      const [verification] = await db
        .select({ identifier: verifications.identifier })
        .from(verifications)
        .where(
          eq(verifications.identifier, `reset-password:${credential.token}`)
        );

      expect(verification).toBeDefined();

      expect(credential.url).toContain(
        `/api/auth/reset-password/${credential.token}`
      );

      queuedUrl = credential.url;
      expect(sendResetPasswordMail).not.toHaveBeenCalled();
    } finally {
      await worker.resume();
    }

    await vi.waitFor(
      () => {
        expect(sendResetPasswordMail).toHaveBeenCalledExactlyOnceWith(
          "auth-email@roadvant.test",
          queuedUrl
        );
      },
      { timeout: 5000 }
    );
  });
});
