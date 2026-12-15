import type {
  CustomerContactResponseDtoOutput,
  CustomerListResponseDtoOutput,
  CustomerLocationResponseDtoOutput,
  CustomerPerformanceResponseDtoOutput,
  CustomerResponseDtoOutput,
} from "@roadvant/api-client";

export type Customer = CustomerResponseDtoOutput;

/** A directory row: the customer with its all-time record. */
export type CustomerListItem = CustomerListResponseDtoOutput["data"][number];

export type CustomerPerformance = CustomerPerformanceResponseDtoOutput;

export type CustomerLocation = CustomerLocationResponseDtoOutput;

export type CustomerContact = CustomerContactResponseDtoOutput;

export type CustomerContactRole = CustomerContact["role"];
