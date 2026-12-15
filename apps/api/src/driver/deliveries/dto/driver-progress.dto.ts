import { createZodDto } from "nestjs-zod";
import { z } from "zod";

import {
  driverEquipmentNumbersResponseSchema,
  driverEquipmentNumbersSchema,
} from "@/deliveries/driver-progress/driver-equipment.schema";
import {
  driverCommandSchema,
  driverProgressResponseSchema,
} from "@/deliveries/driver-progress/driver-progress.service";

export class DriverProgressCommandDto extends createZodDto(
  driverCommandSchema
) {}

export class DriverProgressResponseDto extends createZodDto(
  driverProgressResponseSchema
) {}

export type DriverProgressResponseInput = z.input<
  typeof driverProgressResponseSchema
>;

export class DriverEquipmentNumbersDto extends createZodDto(
  driverEquipmentNumbersSchema
) {}

export class DriverEquipmentNumbersResponseDto extends createZodDto(
  driverEquipmentNumbersResponseSchema
) {}

export type DriverEquipmentNumbersResponseInput = z.input<
  typeof driverEquipmentNumbersResponseSchema
>;
