import { Controller, Get, HttpStatus } from "@nestjs/common";
import { Session } from "@thallesp/nestjs-better-auth";
import { ZodResponse } from "nestjs-zod";

import type { AppSession } from "@/auth/auth.config";
import { ApiErrors } from "@/common/decorators/api-errors.decorator";

import { DriverStatsService } from "./driver-stats.service";
import type { DriverStatsResponseInput } from "./dto/driver-stats.dto";
import { DriverStatsResponseDto } from "./dto/driver-stats.dto";

@ApiErrors(HttpStatus.UNAUTHORIZED, HttpStatus.INTERNAL_SERVER_ERROR)
@Controller("driver/stats")
export class DriverStatsController {
  constructor(private readonly driverStatsService: DriverStatsService) {}

  @ZodResponse({
    description:
      "The signed-in driver's deliveries, miles and on-time rate this month",
    status: HttpStatus.OK,
    type: DriverStatsResponseDto,
  })
  @Get()
  get(@Session() session: AppSession): Promise<DriverStatsResponseInput> {
    return this.driverStatsService.getMonthToDate(session.user.id);
  }
}
