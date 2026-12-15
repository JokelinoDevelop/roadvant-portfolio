import type { ActivityResponseDtoOutput } from "@roadvant/api-client";

export function createActivityFixture(
  data: ActivityResponseDtoOutput["data"] = [],
  meta: Partial<ActivityResponseDtoOutput["meta"]> = {}
): ActivityResponseDtoOutput {
  return {
    data,
    meta: { page: 1, pageCount: 1, pageSize: 10, total: data.length, ...meta },
  };
}
