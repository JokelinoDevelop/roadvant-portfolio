import { Injectable } from "@nestjs/common";

import { DriverRequestNotFoundException } from "@/deliveries/driver-requests/driver-requests.exceptions";

import { DriverRequestSeenRepository } from "./driver-request-seen.repository";

@Injectable()
export class DriverRequestSeenService {
  constructor(private readonly seen: DriverRequestSeenRepository) {}

  /**
   * Records that the driver opened a request. Idempotent: the first call wins
   * and later calls return the same `seenAt`. Requests the driver cannot see
   * are not found, exactly like the detail read.
   */
  async markSeen(
    userId: string,
    verifiedEmail: string | null,
    requestId: string
  ) {
    const now = new Date();

    const firstSeenAt = await this.seen.markFirstSeen(
      requestId,
      userId,
      verifiedEmail,
      now
    );

    if (firstSeenAt) {
      return { seenAt: firstSeenAt };
    }

    const visible = await this.seen.findSeenAt(
      requestId,
      userId,
      verifiedEmail,
      now
    );

    if (!visible?.seenAt) {
      throw new DriverRequestNotFoundException();
    }

    return { seenAt: visible.seenAt };
  }
}
