import { Injectable, Logger } from "@nestjs/common";
import { HealthIndicatorService } from "@nestjs/terminus";

import { InjectDb } from "../database/database.provider";
import type { DatabaseService } from "../database/database.provider";
import { findPostgisVersion } from "../database/postgis";

@Injectable()
export class DatabaseHealthIndicator {
  private readonly logger = new Logger(DatabaseHealthIndicator.name);

  constructor(
    private readonly healthIndicatorService: HealthIndicatorService,
    @InjectDb() private readonly db: DatabaseService
  ) {}

  async isHealthy(key: string) {
    const indicator = this.healthIndicatorService.check(key);

    try {
      const postgisVersion = await findPostgisVersion(this.db);

      if (!postgisVersion) {
        return indicator.down({ message: "PostGIS extension is missing" });
      }

      return indicator.up({ postgis: postgisVersion });
    } catch (error) {
      // The probe is anonymous: the reason goes to the log, not the response.
      this.logger.error(
        "Database readiness check failed",
        error instanceof Error ? error.stack : undefined
      );

      return indicator.down({ message: "unreachable" });
    }
  }
}
