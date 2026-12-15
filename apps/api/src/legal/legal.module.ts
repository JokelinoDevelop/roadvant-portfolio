import { Module } from "@nestjs/common";

import { LegalController } from "./legal.controller";
import { LegalRepository } from "./legal.repository";
import { LegalService } from "./legal.service";

/** Recorded acceptance of the published legal documents. */
@Module({
  controllers: [LegalController],
  providers: [LegalRepository, LegalService],
})
export class LegalModule {}
