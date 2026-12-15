import { Module } from "@nestjs/common";

import { ProofModule } from "@/deliveries/proof/proof.module";

import { DriverProofController } from "./driver-proof.controller";

@Module({
  imports: [ProofModule],
  controllers: [DriverProofController],
})
export class DriverProofModule {}
