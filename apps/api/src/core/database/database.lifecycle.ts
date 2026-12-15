import { Injectable, Logger } from "@nestjs/common";
import type { OnApplicationShutdown } from "@nestjs/common";

import { InjectDb } from "./database.provider";
import type { DatabaseService } from "./database.provider";

/**
 * Drains the Postgres pool when the app shuts down.
 *
 * `pool.end()` waits for checked-out clients to finish, which is the
 * difference between a rolling deploy that lets in-flight requests complete
 * and one that severs them.
 *
 * Requires `enableShutdownHooks()` in `main.ts`.
 */
@Injectable()
export class DatabaseLifecycle implements OnApplicationShutdown {
  private readonly logger = new Logger(DatabaseLifecycle.name);

  constructor(@InjectDb() private readonly db: DatabaseService) {}

  async onApplicationShutdown() {
    try {
      await this.db.$client.end();
      this.logger.log("Postgres pool drained");
    } catch (error) {
      // Best-effort: a pool that is already down must not stall the teardown.
      this.logger.warn(`Postgres pool did not close cleanly: ${String(error)}`);
    }
  }
}
