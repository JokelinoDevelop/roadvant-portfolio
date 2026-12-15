import { Module } from "@nestjs/common";

import { AuthEmailModule } from "../auth-email.module";
import { ConfirmationCodeService } from "./confirmation-code.service";
import { ConfirmationCodesRepository } from "./confirmation-codes.repository";

/** Emailed codes confirming irreversible actions; used by deletion flows. */
@Module({
  imports: [AuthEmailModule],
  providers: [ConfirmationCodesRepository, ConfirmationCodeService],
  exports: [ConfirmationCodeService],
})
export class ConfirmationCodesModule {}
