import type { TestingModule } from "@nestjs/testing";
import { eq } from "drizzle-orm";

import { AuthEmailRepository } from "@/auth/auth-email.repository";
import { verifications } from "@/core/database/schemas/auth.table";

import { db } from "../../helpers/test-database";
import {
  createRepositoryTestModule,
  resetIntegrationDatabase,
} from "../helpers/database-harness";

describe("auth email verification repository (integration)", () => {
  let moduleRef: TestingModule;
  let repository: AuthEmailRepository;

  beforeAll(async () => {
    moduleRef = await createRepositoryTestModule([AuthEmailRepository]);
    repository = moduleRef.get(AuthEmailRepository);
  });

  beforeEach(async () => {
    await resetIntegrationDatabase();
  });

  afterAll(async () => {
    await moduleRef.close();
  });

  it("matches the original OTP under Better Auth's type and email identifier", async () => {
    const expiresAt = new Date(Date.now() + 300_000);

    await db.insert(verifications).values({
      identifier: "sign-in-otp-user@example.test",
      value: "123456:1",
      expiresAt,
    });

    expect(
      await repository.findOtpExpiry("user@example.test", "123456", "sign-in")
    ).toStrictEqual({ expiresAt });

    expect(
      await repository.findOtpExpiry("user@example.test", "654321", "sign-in")
    ).toBeUndefined();

    await db
      .delete(verifications)
      .where(eq(verifications.identifier, "sign-in-otp-user@example.test"));

    expect(
      await repository.findOtpExpiry("user@example.test", "123456", "sign-in")
    ).toBeUndefined();
  });

  it("rejects an older OTP after a resend creates a newer verification row", async () => {
    const oldExpiry = new Date(Date.now() + 200_000);
    const newExpiry = new Date(Date.now() + 300_000);

    await db.insert(verifications).values([
      {
        identifier: "sign-in-otp-user@example.test",
        value: "123456:0",
        createdAt: new Date("2026-01-01T00:00:00.000Z"),
        expiresAt: oldExpiry,
      },
      {
        identifier: "sign-in-otp-user@example.test",
        value: "654321:1",
        createdAt: new Date("2026-01-01T00:01:00.000Z"),
        expiresAt: newExpiry,
      },
    ]);

    expect(
      await repository.findOtpExpiry("user@example.test", "123456", "sign-in")
    ).toBeUndefined();

    expect(
      await repository.findOtpExpiry("user@example.test", "654321", "sign-in")
    ).toStrictEqual({ expiresAt: newExpiry });
  });

  it("finds a reset token only while its verification record exists", async () => {
    const expiresAt = new Date(Date.now() + 1_800_000);

    await db.insert(verifications).values({
      identifier: "reset-password:original-token",
      value: "user-id",
      expiresAt,
    });

    expect(
      await repository.findResetPasswordExpiry("original-token")
    ).toStrictEqual({ expiresAt });

    expect(
      await repository.findResetPasswordExpiry("different-token")
    ).toBeUndefined();
  });
});
