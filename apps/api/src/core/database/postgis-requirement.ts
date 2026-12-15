import { Injectable, Logger } from "@nestjs/common";
import type { OnApplicationBootstrap } from "@nestjs/common";

import { InjectDb } from "./database.provider";
import type { DatabaseService } from "./database.provider";
import { findPostgisVersion, PostgisMissingError } from "./postgis";

/**
 * Refuses to start without PostGIS. All geofence geometry is decided by the
 * database, so running without it would fail on the first upload instead of
 * at deploy time.
 */
@Injectable()
export class PostgisRequirement implements OnApplicationBootstrap {
  private readonly logger = new Logger(PostgisRequirement.name);

  constructor(@InjectDb() private readonly db: DatabaseService) {}

  async onApplicationBootstrap() {
    const version = await findPostgisVersion(this.db);

    if (!version) {
      throw new PostgisMissingError();
    }

    this.logger.log(`PostGIS ${version}`);
  }
}
