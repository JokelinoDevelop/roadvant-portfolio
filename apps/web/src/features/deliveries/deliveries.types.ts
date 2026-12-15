import type {
  ActivityResponseDtoOutput,
  DeliveryDetailResponseDtoOutput,
  DeliveryListResponseDtoOutput,
  StopsControllerSetMilestoneData,
} from "@roadvant/api-client";

export type DeliveryListPage = DeliveryListResponseDtoOutput;

export type DeliveryListItem = DeliveryListResponseDtoOutput["data"][number];

export type DeliveryStatusCounts =
  DeliveryListResponseDtoOutput["meta"]["statusCounts"];

export type DeliveryTodayCounts =
  DeliveryListResponseDtoOutput["meta"]["today"];

export type DeliveryDetail = DeliveryDetailResponseDtoOutput;

export type DeliveryStop = DeliveryDetail["stops"][number];

export type DeliveryAllowedAction = DeliveryDetail["allowedActions"][number];

export type StopMilestoneKind = StopsControllerSetMilestoneData["path"]["type"];

export type DeliveryActivityEvent = ActivityResponseDtoOutput["data"][number];
