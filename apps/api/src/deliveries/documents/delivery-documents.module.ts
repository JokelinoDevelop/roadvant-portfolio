import { BullModule } from "@nestjs/bullmq";
import { Module } from "@nestjs/common";

import { workerProviders } from "@/core/queue/worker-providers";

import { DeliveriesModule } from "../deliveries.module";
import { BrokerDocumentsController } from "./broker-documents.controller";
import { BrokerDocumentsService } from "./broker-documents.service";
import { DocumentCleanupProcessor } from "./cleanup/document-cleanup.processor";
import {
  DOCUMENT_CLEANUP_QUEUE,
  DocumentCleanupQueue,
} from "./cleanup/document-cleanup.queue";
import { DocumentCleanupService } from "./cleanup/document-cleanup.service";
import { DeliveryDocumentsArchiveService } from "./delivery-documents-archive.service";
import { DeliveryDocumentsRepository } from "./delivery-documents.repository";
import { DriverDocumentsService } from "./driver-documents.service";

/**
 * Delivery documents: broker uploads and management, the downloadable
 * archive, driver reads and cleanup.
 */
@Module({
  imports: [
    // For the shared activity writer.
    DeliveriesModule,
    BullModule.registerQueue({ name: DOCUMENT_CLEANUP_QUEUE }),
  ],
  controllers: [BrokerDocumentsController],
  providers: [
    DeliveryDocumentsRepository,
    BrokerDocumentsService,
    DeliveryDocumentsArchiveService,
    DriverDocumentsService,
    DocumentCleanupService,
    ...workerProviders([DocumentCleanupQueue, DocumentCleanupProcessor]),
  ],
  exports: [DriverDocumentsService],
})
export class DeliveryDocumentsModule {}
