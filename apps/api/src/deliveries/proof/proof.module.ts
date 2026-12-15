import { BullModule } from "@nestjs/bullmq";
import { Module } from "@nestjs/common";

import { workerProviders } from "@/core/queue/worker-providers";

import { AccessorialsModule } from "../accessorials/accessorials.module";
import { BrokerProofController } from "./broker-proof.controller";
import { BrokerProofService } from "./broker-proof.service";
import { AbandonedUploadsProcessor } from "./cleanup/abandoned-uploads.processor";
import {
  ABANDONED_UPLOADS_QUEUE,
  AbandonedUploadsQueue,
} from "./cleanup/abandoned-uploads.queue";
import { AbandonedUploadsService } from "./cleanup/abandoned-uploads.service";
import { DriverProofService } from "./driver-proof.service";
import { ProofRepository } from "./proof.repository";

/**
 * Proof of delivery: driver uploads (a lumper receipt also records its
 * charge), broker reads and abandoned-upload cleanup.
 */
@Module({
  imports: [
    AccessorialsModule,
    BullModule.registerQueue({ name: ABANDONED_UPLOADS_QUEUE }),
  ],
  controllers: [BrokerProofController],
  providers: [
    ProofRepository,
    DriverProofService,
    BrokerProofService,
    AbandonedUploadsService,
    ...workerProviders([AbandonedUploadsQueue, AbandonedUploadsProcessor]),
  ],
  exports: [DriverProofService],
})
export class ProofModule {}
