import {
  Body,
  Controller,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
} from "@nestjs/common";
import { Session } from "@thallesp/nestjs-better-auth";
import { ZodResponse } from "nestjs-zod";

import type { AppSession } from "@/auth/auth.config";
import { ApiErrors } from "@/common/decorators/api-errors.decorator";
import { DriverProofService } from "@/deliveries/proof/driver-proof.service";

import {
  FinalizeProofFileDto,
  FinalizeProofFileResponseDto,
  ProofUploadResponseDto,
  RequestProofUploadDto,
  SaveStopProofDto,
  StopProofResponseDto,
} from "./dto/driver-proof.dto";
import type {
  FinalizeProofFileResponseInput,
  ProofUploadResponseInput,
  StopProofResponseInput,
} from "./dto/driver-proof.dto";

@ApiErrors(
  HttpStatus.BAD_REQUEST,
  HttpStatus.UNAUTHORIZED,
  HttpStatus.NOT_FOUND,
  HttpStatus.CONFLICT,
  HttpStatus.INTERNAL_SERVER_ERROR
)
@Controller("driver/deliveries")
export class DriverProofController {
  constructor(private readonly proof: DriverProofService) {}

  @ZodResponse({
    status: HttpStatus.OK,
    type: ProofUploadResponseDto,
    description:
      "Register a proof file and get a short-lived upload link; retrying with the same file id is idempotent",
  })
  @Post(":requestId/stops/:stopId/proof-files")
  requestUpload(
    @Param("requestId", ParseUUIDPipe) requestId: string,
    @Param("stopId", ParseUUIDPipe) stopId: string,
    @Body() body: RequestProofUploadDto,
    @Session() session: AppSession
  ): Promise<ProofUploadResponseInput> {
    return this.proof.requestUpload(session.user.id, requestId, stopId, body);
  }

  @ZodResponse({
    status: HttpStatus.OK,
    type: FinalizeProofFileResponseDto,
    description:
      "Confirm a proof file reached storage; a lumper receipt carries the amount paid and records a lumper charge",
  })
  @Post(":requestId/proof-files/:fileId/finalize")
  finalize(
    @Param("requestId", ParseUUIDPipe) requestId: string,
    @Param("fileId", ParseUUIDPipe) fileId: string,
    @Body() body: FinalizeProofFileDto,
    @Session() session: AppSession
  ): Promise<FinalizeProofFileResponseInput> {
    return this.proof.finalize(session.user.id, requestId, fileId, body);
  }

  @ZodResponse({
    status: HttpStatus.OK,
    type: StopProofResponseDto,
    description: "Create or replace the stop's proof record",
  })
  @Put(":requestId/stops/:stopId/proof")
  saveStopProof(
    @Param("requestId", ParseUUIDPipe) requestId: string,
    @Param("stopId", ParseUUIDPipe) stopId: string,
    @Body() body: SaveStopProofDto,
    @Session() session: AppSession
  ): Promise<StopProofResponseInput> {
    return this.proof.saveStopProof(session.user.id, requestId, stopId, body);
  }
}
