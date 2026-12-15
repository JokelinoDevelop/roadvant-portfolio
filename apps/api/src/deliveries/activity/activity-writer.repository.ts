import { TransactionHost } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import { deliveryActivityEvents } from "@/core/database/schemas";
import type { DeliveryActivityEventInsert } from "@/core/database/schemas";

@Injectable()
export class ActivityWriterRepository {
  constructor(
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>
  ) {}

  async append(input: DeliveryActivityEventInsert) {
    await this.txHost.tx.insert(deliveryActivityEvents).values(input);
  }
}
