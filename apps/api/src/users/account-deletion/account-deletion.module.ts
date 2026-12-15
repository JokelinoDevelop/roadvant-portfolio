import { BullModule } from "@nestjs/bullmq";
import { Module } from "@nestjs/common";

import { ConfirmationCodesModule } from "@/auth/confirmation-codes/confirmation-codes.module";
import { workerProviders } from "@/core/queue/worker-providers";
import { DeliveriesModule } from "@/deliveries/deliveries.module";

import {
  AccountDeletionController,
  AdminAccountDeletionController,
} from "./account-deletion.controller";
import { AccountDeletionProcessor } from "./account-deletion.processor";
import {
  ACCOUNT_DELETION_QUEUE,
  AccountDeletionQueue,
} from "./account-deletion.queue";
import { AccountDeletionReconciler } from "./account-deletion.reconciler";
import { AccountDeletionRepository } from "./account-deletion.repository";
import { AccountDeletionService } from "./account-deletion.service";

/** Self-service and admin account deletion, with background erasure. */
@Module({
  imports: [
    ConfirmationCodesModule,
    DeliveriesModule,
    BullModule.registerQueue({ name: ACCOUNT_DELETION_QUEUE }),
  ],
  controllers: [AccountDeletionController, AdminAccountDeletionController],
  providers: [
    AccountDeletionRepository,
    AccountDeletionService,
    AccountDeletionQueue,
    ...workerProviders([AccountDeletionProcessor, AccountDeletionReconciler]),
  ],
})
export class AccountDeletionModule {}
