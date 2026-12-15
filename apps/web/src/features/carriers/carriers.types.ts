import type {
  CarrierDriverResponseDtoOutput,
  CarrierListResponseDtoOutput,
  CarrierPerformanceResponseDtoOutput,
  CarrierResponseDtoOutput,
} from "@roadvant/api-client";

export type Carrier = CarrierResponseDtoOutput;

export type CarrierListItem = CarrierListResponseDtoOutput["data"][number];

export type CarrierStatus = Carrier["status"];

export type CarrierPerformance = CarrierPerformanceResponseDtoOutput;

export type CarrierDriver = CarrierDriverResponseDtoOutput;
