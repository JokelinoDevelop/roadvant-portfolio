import {
  Body,
  Post,
  Controller,
  Get,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Put,
  Query,
} from "@nestjs/common";
import { Session } from "@thallesp/nestjs-better-auth";
import { ZodResponse } from "nestjs-zod";

import type { AppSession } from "@/auth/auth.config";
import { ApiErrors } from "@/common/decorators/api-errors.decorator";
import { DriverEquipmentService } from "@/deliveries/driver-progress/driver-equipment.service";
import { DriverProgressService } from "@/deliveries/driver-progress/driver-progress.service";

import { DriverReadsService } from "../reads/driver-reads.service";
import { verifiedEmail } from "../verified-email";
import { DriverPathResponseDto } from "./dto/driver-path.dto";
import type { DriverPathResponseInput } from "./dto/driver-path.dto";
import {
  DriverEquipmentNumbersDto,
  DriverEquipmentNumbersResponseDto,
  DriverProgressCommandDto,
  DriverProgressResponseDto,
} from "./dto/driver-progress.dto";
import type {
  DriverEquipmentNumbersResponseInput,
  DriverProgressResponseInput,
} from "./dto/driver-progress.dto";
import type { DriverDeliveryDetailResponseInput } from "./dto/get-driver-delivery.dto";
import { DriverDeliveryDetailResponseDto } from "./dto/get-driver-delivery.dto";
import type { DriverDeliveryListResponseInput } from "./dto/list-driver-deliveries.dto";
import {
  DriverDeliveryListQueryDto,
  DriverDeliveryListResponseDto,
} from "./dto/list-driver-deliveries.dto";

@ApiErrors(
  HttpStatus.BAD_REQUEST,
  HttpStatus.UNAUTHORIZED,
  HttpStatus.NOT_FOUND,
  HttpStatus.INTERNAL_SERVER_ERROR
)
@Controller("driver/deliveries")
export class DriverDeliveriesController {
  constructor(
    private readonly reads: DriverReadsService,
    private readonly progress: DriverProgressService,
    private readonly equipment: DriverEquipmentService
  ) {}

  @ZodResponse({
    status: HttpStatus.OK,
    type: DriverDeliveryListResponseDto,
    description: "List the driver's accepted active or completed deliveries",
  })
  @Get()
  list(
    @Query() query: DriverDeliveryListQueryDto,
    @Session() session: AppSession
  ): Promise<DriverDeliveryListResponseInput> {
    return this.reads.listDeliveriesForDriver(
      session.user.id,
      verifiedEmail(session),
      query.page,
      query.pageSize,
      query.view
    );
  }

  @ZodResponse({
    status: HttpStatus.OK,
    type: DriverDeliveryDetailResponseDto,
    description: "Get accepted delivery details using its driver request ID",
  })
  @Get(":requestId")
  get(
    @Param("requestId", ParseUUIDPipe) requestId: string,
    @Session() session: AppSession
  ): Promise<DriverDeliveryDetailResponseInput> {
    return this.reads.getDeliveryForDriver(session.user.id, requestId);
  }
  @ZodResponse({
    status: HttpStatus.OK,
    type: DriverPathResponseDto,
    description: "Get the recorded path of the driver's accepted delivery",
  })
  @Get(":requestId/path")
  path(
    @Param("requestId", ParseUUIDPipe) requestId: string,
    @Session() session: AppSession
  ): Promise<DriverPathResponseInput> {
    return this.reads.getPathForDriver(session.user.id, requestId);
  }

  @ApiErrors(HttpStatus.CONFLICT)
  @Put(":requestId/equipment")
  @ZodResponse({
    status: HttpStatus.OK,
    type: DriverEquipmentNumbersResponseDto,
    description:
      "Set the truck and trailer numbers of the driver's accepted, active assignment",
  })
  setEquipmentNumbers(
    @Param("requestId", ParseUUIDPipe) requestId: string,
    @Body() body: DriverEquipmentNumbersDto,
    @Session() session: AppSession
  ): Promise<DriverEquipmentNumbersResponseInput> {
    return this.equipment.setNumbers(session.user.id, requestId, body);
  }

  @ApiErrors(HttpStatus.CONFLICT)
  @Post(":requestId/stops/:stopId/arrival")
  @ZodResponse({
    status: HttpStatus.OK,
    type: DriverProgressResponseDto,
    description: "Record driver arrival",
  })
  arrival(
    @Param("requestId", ParseUUIDPipe) requestId: string,
    @Param("stopId", ParseUUIDPipe) stopId: string,
    @Body() body: DriverProgressCommandDto,
    @Session() session: AppSession
  ): Promise<DriverProgressResponseInput> {
    return this.progress.arrival(session.user.id, requestId, stopId, body);
  }

  @ApiErrors(HttpStatus.CONFLICT)
  @Post(":requestId/stops/:stopId/departure")
  @ZodResponse({
    status: HttpStatus.OK,
    type: DriverProgressResponseDto,
    description: "Record driver departure",
  })
  departure(
    @Param("requestId", ParseUUIDPipe) requestId: string,
    @Param("stopId", ParseUUIDPipe) stopId: string,
    @Body() body: DriverProgressCommandDto,
    @Session() session: AppSession
  ): Promise<DriverProgressResponseInput> {
    return this.progress.departure(session.user.id, requestId, stopId, body);
  }

  @ApiErrors(HttpStatus.CONFLICT)
  @Post(":requestId/complete")
  @ZodResponse({
    status: HttpStatus.OK,
    type: DriverProgressResponseDto,
    description: "Record driver complete",
  })
  complete(
    @Param("requestId", ParseUUIDPipe) requestId: string,
    @Body() body: DriverProgressCommandDto,
    @Session() session: AppSession
  ): Promise<DriverProgressResponseInput> {
    return this.progress.complete(session.user.id, requestId, body);
  }

  @ApiErrors(HttpStatus.CONFLICT)
  @Post(":requestId/cancel")
  @ZodResponse({
    status: HttpStatus.OK,
    type: DriverProgressResponseDto,
    description: "Record driver cancel",
  })
  cancel(
    @Param("requestId", ParseUUIDPipe) requestId: string,
    @Body() body: DriverProgressCommandDto,
    @Session() session: AppSession
  ): Promise<DriverProgressResponseInput> {
    return this.progress.cancel(session.user.id, requestId, body);
  }
}
