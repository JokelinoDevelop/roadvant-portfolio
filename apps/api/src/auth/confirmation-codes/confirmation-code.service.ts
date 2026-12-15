import { randomInt, timingSafeEqual } from "node:crypto";

import { BadRequestException, Injectable } from "@nestjs/common";

import { AuthEmailQueue } from "../auth-email.queue";
import { ConfirmationCodesRepository } from "./confirmation-codes.repository";
import type { ConfirmationPurpose } from "./confirmation-codes.repository";

/** Like Better Auth's email OTPs: five minutes, then ask again. */
const CODE_LIFETIME_MS = 5 * 60_000;

/** Wrong guesses allowed before the code stops working. */
const MAX_ATTEMPTS = 5;

/** A wrong, expired or used-up code; the user asks for a new one. */
export class ConfirmationCodeInvalidException extends BadRequestException {
  constructor() {
    super("That code is wrong or has expired. Ask for a new one.");
  }
}

function sameCode(left: string, right: string) {
  return (
    left.length === right.length &&
    timingSafeEqual(Buffer.from(left), Buffer.from(right))
  );
}

/**
 * Emailed six-digit codes that confirm an irreversible action (deleting an
 * account or an organization). A code rather than a password, because Google
 * and email-code users have no password.
 */
@Injectable()
export class ConfirmationCodeService {
  constructor(
    private readonly codes: ConfirmationCodesRepository,
    private readonly emails: AuthEmailQueue
  ) {}

  /** Stores a fresh code, replacing any earlier one, and emails it. */
  async send(purpose: ConfirmationPurpose, email: string) {
    const code = randomInt(0, 1_000_000).toString().padStart(6, "0");

    await this.codes.replace(
      purpose,
      email,
      code,
      new Date(Date.now() + CODE_LIFETIME_MS)
    );

    await this.emails.enqueueOtp(email, code, purpose, purpose);
  }

  /**
   * Accepts the current, unexpired code once. Wrong guesses count against it,
   * and the code is gone after the last allowed one or after it is used.
   * Must not run inside a transaction that may roll back the attempt count.
   */
  async consume(
    purpose: ConfirmationPurpose,
    email: string,
    candidate: string
  ) {
    const stored = await this.codes.findLatest(purpose, email);

    if (!stored || stored.expiresAt.getTime() <= Date.now()) {
      throw new ConfirmationCodeInvalidException();
    }

    const separator = stored.value.lastIndexOf(":");
    const code = stored.value.slice(0, separator);
    const attempts = Number(stored.value.slice(separator + 1));

    // Each write is conditional on the value just read, so parallel guesses
    // cannot share one attempt or reuse a code another request consumed.
    if (sameCode(code, candidate)) {
      if (await this.codes.consume(stored.id, stored.value)) {
        return;
      }

      throw new ConfirmationCodeInvalidException();
    }

    await (attempts + 1 >= MAX_ATTEMPTS
      ? this.codes.consume(stored.id, stored.value)
      : this.codes.recordWrongGuess(
          stored.id,
          stored.value,
          `${code}:${attempts + 1}`
        ));

    throw new ConfirmationCodeInvalidException();
  }
}
