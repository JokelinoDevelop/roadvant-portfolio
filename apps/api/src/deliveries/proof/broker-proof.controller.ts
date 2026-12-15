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
import { RequireOrganizationPermissions } from "@/auth/permissions.decorator";
import { ApiErrors } from "@/common/decorators/api-errors.decorator";
import { requireActiveOrganizationId } from "@/organizations/organization-session";
import { RequireDeliveryInScope } from "@/teams/customer-scope/customer-scope.decorator";

import { BrokerProofService } from "./broker-proof.service";
import { DeliveryProofResponseDto } from "./dto/delivery-proof.dto";
import type { DeliveryProofResponseInput } from "./dto/delivery-proof.dto";

@ApiErrors(
  HttpStatus.BAD_REQUEST,
  HttpStatus.UNAUTHORIZED,
  HttpStatus.FORBIDDEN,
  HttpStatus.NOT_FOUND,
  HttpStatus.INTERNAL_SERVER_ERROR
)
@RequireDeliveryInScope("deliveryId")
@Controller("deliveries")
export class BrokerProofController {
  constructor(private readonly proof: BrokerProofService) {}

  @ZodResponse({
    description: "Get each stop's proof of delivery with download links",
    status: HttpStatus.OK,
    type: DeliveryProofResponseDto,
  })
  @RequireOrganizationPermissions({ delivery: ["read"] })
  @Get(":deliveryId/proof")
  get(
    @Param("deliveryId", ParseUUIDPipe) deliveryId: string,
    @Session() session: AppSession
  ): Promise<DeliveryProofResponseInput> {
    return this.proof.getDeliveryProof(
      requireActiveOrganizationId(session),
      deliveryId
    );
  }
}
