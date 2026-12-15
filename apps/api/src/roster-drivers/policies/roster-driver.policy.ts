import { Injectable } from "@nestjs/common";

import type { RosterDriver } from "@/core/database/schemas";

import { RosterDriverArchivedException } from "../roster-driver.exceptions";

@Injectable()
export class RosterDriverPolicy {
  /**
   * Archived drivers keep their existing loads but cannot be put on another
   * one. The caller resolves the driver under a row lock so a concurrent
   * archive cannot slip past this check.
   * @throws {RosterDriverArchivedException} when the driver is archived.
   */
  assertAssignableToDelivery(driver: Pick<RosterDriver, "archivedAt">) {
    if (driver.archivedAt) {
      throw new RosterDriverArchivedException();
    }
  }
}
