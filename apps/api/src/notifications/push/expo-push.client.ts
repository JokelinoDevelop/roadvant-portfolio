import { Injectable } from "@nestjs/common";
import { Expo } from "expo-server-sdk";
import type {
  ExpoPushMessage,
  ExpoPushReceipt,
  ExpoPushTicket,
} from "expo-server-sdk";

import { env } from "@/env";

/** The Expo push service: the one place that talks to it. */
@Injectable()
export class ExpoPushClient {
  private readonly expo = new Expo({ accessToken: env.EXPO_ACCESS_TOKEN });

  /** Sends messages in Expo's chunk size; tickets come back in message order. */
  async send(messages: ExpoPushMessage[]): Promise<ExpoPushTicket[]> {
    const tickets: ExpoPushTicket[] = [];

    for (const chunk of this.expo.chunkPushNotifications(messages)) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- Chunks go one at a time so tickets keep message order.
      tickets.push(...(await this.expo.sendPushNotificationsAsync(chunk)));
    }

    return tickets;
  }

  /** Delivery receipts by ticket id; a missing id has no receipt yet. */
  async receipts(
    ticketIds: string[]
  ): Promise<Record<string, ExpoPushReceipt>> {
    const chunks = await Promise.all(
      this.expo
        .chunkPushNotificationReceiptIds(ticketIds)
        .map((chunk) => this.expo.getPushNotificationReceiptsAsync(chunk))
    );

    return Object.assign({}, ...chunks);
  }
}
