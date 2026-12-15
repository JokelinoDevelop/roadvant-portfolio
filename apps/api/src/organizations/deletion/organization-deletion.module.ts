import { BullModule } from "@nestjs/bullmq";
import { Module } from "@nestjs/common";

import { ConfirmationCodesModule } from "@/auth/confirmation-codes/confirmation-codes.module";
import { workerProviders } from "@/core/queue/worker-providers";
import { DeliveriesModule } from "@/deliveries/deliveries.module";

import { OrganizationExportController } from "../export/organization-export.controller";
import { OrganizationExportProcessor } from "../export/organization-export.processor";
import {
  ORGANIZATION_EXPORT_QUEUE,
  OrganizationExportQueue,
} from "../export/organization-export.queue";
import { OrganizationExportReconciler } from "../export/organization-export.reconciler";
import { OrganizationExportRepository } from "../export/organization-export.repository";
import { OrganizationExportService } from "../export/organization-export.service";
import { OrganizationDeletionController } from "./organization-deletion.controller";
import { OrganizationDeletionProcessor } from "./organization-deletion.processor";
import {
  ORGANIZATION_DELETION_QUEUE,
  OrganizationDeletionQueue,
} from "./organization-deletion.queue";
import { OrganizationDeletionRepository } from "./organization-deletion.repository";
import { OrganizationDeletionService } from "./organization-deletion.service";
import { OrganizationNoticeProcessor } from "./organization-notice.processor";
import {
  ORGANIZATION_NOTICE_QUEUE,
  OrganizationNoticeQueue,
} from "./organization-notice.queue";

/**
 * An organization's end of life: exporting its records and scheduled,
 * reversible deletion with background erasure.
 */
@Module({
  imports: [
    ConfirmationCodesModule,
    DeliveriesModule,
    BullModule.registerQueue({ name: ORGANIZATION_DELETION_QUEUE }),
    BullModule.registerQueue({ name: ORGANIZATION_EXPORT_QUEUE }),
    BullModule.registerQueue({ name: ORGANIZATION_NOTICE_QUEUE }),
  ],
  controllers: [OrganizationDeletionController, OrganizationExportController],
  providers: [
    OrganizationDeletionRepository,
    OrganizationDeletionService,
    OrganizationDeletionQueue,
    OrganizationNoticeQueue,
    OrganizationExportRepository,
    OrganizationExportService,
    OrganizationExportQueue,
    ...workerProviders([
      OrganizationDeletionProcessor,
      OrganizationNoticeProcessor,
      OrganizationExportProcessor,
      OrganizationExportReconciler,
    ]),
  ],
  exports: [OrganizationDeletionService],
})
export class OrganizationDeletionModule {}
