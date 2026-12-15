import type { BrokerDocumentsControllerListResponse } from "@roadvant/api-client";

export type DeliveryDocument =
  BrokerDocumentsControllerListResponse["data"][number];
