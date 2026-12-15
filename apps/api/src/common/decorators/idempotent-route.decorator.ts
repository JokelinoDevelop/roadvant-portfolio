import { applyDecorators } from "@nestjs/common";
import { Idempotent } from "@nestjs/idempotency";
import { ApiHeader } from "@nestjs/swagger";

/**
 * Makes a creating route safe to retry. A client that sends the same
 * `Idempotency-Key` again (after a timeout, or a retry of a write it cannot
 * confirm) gets the first response replayed instead of a second record. The
 * key is optional, and documented so the generated client types it.
 */
export function IdempotentRoute() {
  return applyDecorators(
    Idempotent(),
    ApiHeader({
      name: "Idempotency-Key",
      required: false,
      description:
        "A key (1–255 printable ASCII characters, such as a UUID) generated once per user action and reused on every retry of it. A repeated key replays the first response; reusing it with a different body is a 422.",
    })
  );
}
