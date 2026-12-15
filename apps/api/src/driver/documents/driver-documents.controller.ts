import {
  Controller,
  Get,
  HttpStatus,
  Param,
  ParseUUIDPipe,
} from "@nestjs/common";
import { Session } from "@thallesp/nestjs-better-auth";
import { ZodResponse } from "nestjs-zod";

import type { AppSession } from "@/auth/auth.config";
import { ApiErrors } from "@/common/decorators/api-errors.decorator";
import { DriverDocumentsService } from "@/deliveries/documents/driver-documents.service";

import {
  DriverDocumentDownloadDto,
  DriverDocumentListDto,
} from "./dto/driver-documents.dto";
import type {
  DriverDocumentDownloadInput,
  DriverDocumentListInput,
} from "./dto/driver-documents.dto";

@ApiErrors(
  HttpStatus.BAD_REQUEST,
  HttpStatus.UNAUTHORIZED,
  HttpStatus.NOT_FOUND,
  HttpStatus.INTERNAL_SERVER_ERROR
)
@Controller("driver/deliveries/:requestId/documents")
export class DriverDocumentsController {
  constructor(private readonly documents: DriverDocumentsService) {}

  @ZodResponse({
    status: HttpStatus.OK,
    type: DriverDocumentListDto,
    description:
      "List the documents the broker shared on the driver's accepted delivery",
  })
  @Get()
  list(
    @Param("requestId", ParseUUIDPipe) requestId: string,
    @Session() session: AppSession
  ): Promise<DriverDocumentListInput> {
    return this.documents.list(session.user.id, requestId);
  }

  @ZodResponse({
    status: HttpStatus.OK,
    type: DriverDocumentDownloadDto,
    description: "Get a short-lived link that opens a shared document",
  })
  @Get(":documentId/download-url")
  downloadUrl(
    @Param("requestId", ParseUUIDPipe) requestId: string,
    @Param("documentId", ParseUUIDPipe) documentId: string,
    @Session() session: AppSession
  ): Promise<DriverDocumentDownloadInput> {
    return this.documents.createDownloadUrl(
      session.user.id,
      requestId,
      documentId
    );
  }
}
