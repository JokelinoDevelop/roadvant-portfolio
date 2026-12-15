import { Module } from "@nestjs/common";
import { IdempotencyModule } from "@nestjs/idempotency";

import { DatabaseProvider } from "@/core/database/database.provider";

import { DrizzleIdempotencyStore } from "./drizzle-idempotency.store";

type ScopedRequest = {
  session?: {
    user: { id: string };
    session: { activeOrganizationId?: string | null };
  } | null;
};

/**
 * `Idempotency-Key` support for `@IdempotentRoute()` handlers, stored in
 * PostgreSQL. Keys are namespaced per user and active organization, so two
 * clients that pick the same key never see each other's responses, and a
 * user who switches organization never replays the other one's result.
 */
@Module({
  imports: [
    IdempotencyModule.forRoot({
      // Only successes are replayed. A refused create (403 before email
      // verification, 409 on a taken load number) runs again on retry, so
      // fixing the cause elsewhere and resubmitting works, and Better Auth's
      // error codes are never flattened into a stored generic body.
      storeIf: (status) => status >= 200 && status < 300,
      scope: {
        http: (request: ScopedRequest) =>
          request.session
            ? `${request.session.user.id}:${request.session.session.activeOrganizationId ?? ""}`
            : undefined,
      },
    }),
  ],
  providers: [DatabaseProvider, DrizzleIdempotencyStore],
})
export class CoreIdempotencyModule {}
