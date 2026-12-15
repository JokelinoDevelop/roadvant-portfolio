import { Injectable } from "@nestjs/common";

import type { Carrier } from "@/core/database/schemas";

import {
  CarrierArchivedException,
  CarrierBlockedException,
} from "../carrier.exceptions";

@Injectable()
export class CarrierPolicy {
  /**
   * Blocked or archived carriers keep their existing loads but cannot be
   * assigned to another one. The caller resolves the carrier under a row lock
   * so a concurrent block or archive cannot slip past this check.
   * @throws {CarrierArchivedException} when the carrier is archived.
   * @throws {CarrierBlockedException} when the carrier is blocked.
   */
  assertAssignableToDelivery(carrier: Pick<Carrier, "archivedAt" | "status">) {
    if (carrier.archivedAt) {
      throw new CarrierArchivedException();
    }

    if (carrier.status === "blocked") {
      throw new CarrierBlockedException();
    }
  }
}
