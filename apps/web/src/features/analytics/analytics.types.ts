import type {
  AnalyticsControllerGetData,
  AnalyticsResponseDtoOutput,
} from "@roadvant/api-client";

export type AnalyticsReport = AnalyticsResponseDtoOutput;

export type AnalyticsDriverRow = AnalyticsReport["drivers"][number];

export type AnalyticsCustomerRow = AnalyticsReport["customers"][number];

export type AnalyticsCarrierRow = AnalyticsReport["carriers"][number];

export type AnalyticsLaneRow = AnalyticsReport["lanes"][number];

export type AnalyticsTrendPoint = AnalyticsReport["trend"]["points"][number];

/** Inclusive calendar dates (YYYY-MM-DD) on the organization's clock. */
export type AnalyticsDateRange = AnalyticsControllerGetData["query"];
