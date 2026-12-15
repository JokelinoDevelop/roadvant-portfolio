import { Injectable } from "@nestjs/common";

import type { CustomerLocation } from "@/core/database/schemas";

import { CustomerLocationArchivedException } from "../customer.exceptions";

@Injectable()
export class CustomerLocationPolicy {
  /**
   * Archived locations keep the stops already planned from them but cannot be
   * picked for another. The caller resolves the location within the
   * delivery's customer and holds its row lock.
   * @throws {CustomerLocationArchivedException} when the location is archived.
   */
  assertPickableForStop(location: Pick<CustomerLocation, "archivedAt">): void {
    if (location.archivedAt) {
      throw new CustomerLocationArchivedException();
    }
  }
}
