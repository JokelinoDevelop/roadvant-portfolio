import { Injectable } from "@nestjs/common";

import { ActivityWriterRepository } from "../activity/activity-writer.repository";
import { DeliveryNotFoundException } from "../delivery/delivery.exceptions";
import { accessorialActivity } from "./accessorial-activity";
import { AccessorialsRepository } from "./accessorials.repository";
import { AccessorialSettingsRepository } from "./settings/accessorial-settings.repository";

export type LumperReceipt = {
  organizationId: string;
  deliveryId: string;
  stopId: string;
  receiptFileId: string;
  driverId: string;
  amountCents: number;
  paymentNote: string | null;
};

/** Lumper charges the driver reports with a receipt photo. */
@Injectable()
export class LumperAccessorialsService {
  constructor(
    private readonly accessorials: AccessorialsRepository,
    private readonly settings: AccessorialSettingsRepository,
    private readonly activity: ActivityWriterRepository
  ) {}

  /**
   * Record a pending lumper charge for an uploaded receipt, in the
   * organization's currency. Must run in the transaction that marks the
   * receipt uploaded, so a receipt never exists without its charge. Locks the
   * delivery first, like every accessorial write. Idempotent per receipt.
   */
  async recordReceipt(receipt: LumperReceipt) {
    const delivery = await this.accessorials.lockDelivery(
      receipt.organizationId,
      receipt.deliveryId
    );

    if (!delivery) {
      throw new DeliveryNotFoundException();
    }

    const existing = await this.accessorials.findByReceiptFile(
      receipt.receiptFileId
    );

    if (existing) {
      return existing;
    }

    const { currency } = await this.settings.find(receipt.organizationId);

    const created = await this.accessorials.insert({
      organizationId: receipt.organizationId,
      deliveryId: receipt.deliveryId,
      stopId: receipt.stopId,
      kind: "lumper",
      amountCents: receipt.amountCents,
      currency,
      receiptFileId: receipt.receiptFileId,
      paymentNote: receipt.paymentNote,
      reportedBy: receipt.driverId,
    });

    const stop = await this.accessorials.findStopLabel(receipt.stopId);

    await this.activity.append(
      accessorialActivity(created, stop, {
        action: "reported",
        actorId: receipt.driverId,
        note: null,
        occurredAt: new Date(),
      })
    );

    return created;
  }
}
