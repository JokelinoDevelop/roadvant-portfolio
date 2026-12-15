import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  StreamableFile,
} from "@nestjs/common";
import { ApiOkResponse, ApiProduces } from "@nestjs/swagger";
import { Session } from "@thallesp/nestjs-better-auth";
import { ZodResponse } from "nestjs-zod";

import type { AppSession } from "@/auth/auth.config";
import { RequireOrganizationPermissions } from "@/auth/permissions.decorator";
import { ApiErrors } from "@/common/decorators/api-errors.decorator";
import { requireActiveOrganizationId } from "@/organizations/organization-session";
import { RequireDeliveryInScope } from "@/teams/customer-scope/customer-scope.decorator";

import { BrokerDocumentsService } from "./broker-documents.service";
import { DeliveryDocumentsArchiveService } from "./delivery-documents-archive.service";
import {
  DeliveryDocumentDto,
  DeliveryDocumentListDto,
  DocumentDownloadDto,
  DocumentUploadResponseDto,
  RequestDocumentUploadDto,
  UpdateDocumentDto,
} from "./dto/delivery-document.dto";
import type {
  DeliveryDocumentInput,
  DeliveryDocumentListInput,
  DocumentDownloadInput,
  DocumentUploadResponseInput,
} from "./dto/delivery-document.dto";

@ApiErrors(
  HttpStatus.BAD_REQUEST,
  HttpStatus.UNAUTHORIZED,
  HttpStatus.FORBIDDEN,
  HttpStatus.NOT_FOUND,
  HttpStatus.INTERNAL_SERVER_ERROR
)
@RequireDeliveryInScope("deliveryId")
@Controller("deliveries/:deliveryId/documents")
export class BrokerDocumentsController {
  constructor(
    private readonly documents: BrokerDocumentsService,
    private readonly archives: DeliveryDocumentsArchiveService
  ) {}

  @ApiProduces("application/zip")
  @ApiOkResponse({
    description:
      "Download every uploaded document and proof photo of the delivery as one ZIP",
    schema: { type: "string", format: "binary" },
  })
  @ApiErrors(HttpStatus.CONFLICT)
  @RequireOrganizationPermissions({ delivery: ["read"] })
  @Get("archive")
  async archive(
    @Param("deliveryId", ParseUUIDPipe) deliveryId: string,
    @Session() session: AppSession
  ): Promise<StreamableFile> {
    const archive = await this.archives.open(
      requireActiveOrganizationId(session),
      deliveryId
    );

    return new StreamableFile(archive.stream, {
      type: "application/zip",
      disposition: archive.contentDisposition,
    });
  }

  @ZodResponse({
    description: "List a delivery's uploaded documents, newest first",
    status: HttpStatus.OK,
    type: DeliveryDocumentListDto,
  })
  @RequireOrganizationPermissions({ delivery: ["read"] })
  @Get()
  list(
    @Param("deliveryId", ParseUUIDPipe) deliveryId: string,
    @Session() session: AppSession
  ): Promise<DeliveryDocumentListInput> {
    return this.documents.list(
      requireActiveOrganizationId(session),
      deliveryId
    );
  }

  @ZodResponse({
    description:
      "Register a document and get a short-lived upload link; finalize it after uploading",
    status: HttpStatus.CREATED,
    type: DocumentUploadResponseDto,
  })
  @ApiErrors(HttpStatus.CONFLICT)
  @RequireOrganizationPermissions({ document: ["manage"] })
  @Post()
  requestUpload(
    @Param("deliveryId", ParseUUIDPipe) deliveryId: string,
    @Body() body: RequestDocumentUploadDto,
    @Session() session: AppSession
  ): Promise<DocumentUploadResponseInput> {
    return this.documents.requestUpload(
      requireActiveOrganizationId(session),
      deliveryId,
      session.user.id,
      body
    );
  }

  @ZodResponse({
    description: "Confirm a document reached storage",
    status: HttpStatus.OK,
    type: DeliveryDocumentDto,
  })
  @ApiErrors(HttpStatus.CONFLICT)
  @RequireOrganizationPermissions({ document: ["manage"] })
  @HttpCode(HttpStatus.OK)
  @Post(":documentId/finalize")
  finalize(
    @Param("deliveryId", ParseUUIDPipe) deliveryId: string,
    @Param("documentId", ParseUUIDPipe) documentId: string,
    @Session() session: AppSession
  ): Promise<DeliveryDocumentInput> {
    return this.documents.finalize(
      requireActiveOrganizationId(session),
      deliveryId,
      documentId,
      session.user.id
    );
  }

  @ZodResponse({
    description: "Get a short-lived link that opens the document",
    status: HttpStatus.OK,
    type: DocumentDownloadDto,
  })
  @RequireOrganizationPermissions({ delivery: ["read"] })
  @Get(":documentId/download-url")
  downloadUrl(
    @Param("deliveryId", ParseUUIDPipe) deliveryId: string,
    @Param("documentId", ParseUUIDPipe) documentId: string,
    @Session() session: AppSession
  ): Promise<DocumentDownloadInput> {
    return this.documents.createDownloadUrl(
      requireActiveOrganizationId(session),
      deliveryId,
      documentId
    );
  }

  @ZodResponse({
    description: "Rename a document, change its kind or its driver visibility",
    status: HttpStatus.OK,
    type: DeliveryDocumentDto,
  })
  @RequireOrganizationPermissions({ document: ["manage"] })
  @Patch(":documentId")
  update(
    @Param("deliveryId", ParseUUIDPipe) deliveryId: string,
    @Param("documentId", ParseUUIDPipe) documentId: string,
    @Body() body: UpdateDocumentDto,
    @Session() session: AppSession
  ): Promise<DeliveryDocumentInput> {
    return this.documents.update(
      requireActiveOrganizationId(session),
      deliveryId,
      documentId,
      body
    );
  }

  @RequireOrganizationPermissions({ document: ["manage"] })
  @HttpCode(HttpStatus.NO_CONTENT)
  @Delete(":documentId")
  async remove(
    @Param("deliveryId", ParseUUIDPipe) deliveryId: string,
    @Param("documentId", ParseUUIDPipe) documentId: string,
    @Session() session: AppSession
  ): Promise<void> {
    await this.documents.softDelete(
      requireActiveOrganizationId(session),
      deliveryId,
      documentId,
      session.user.id
    );
  }
}
