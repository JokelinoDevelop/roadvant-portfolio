import { DeliverySchedule } from "@roadvant/api-client";
import type { DeliveryScheduleControllerFindResponse } from "@roadvant/api-client";
import { keepPreviousData, queryOptions } from "@tanstack/react-query";

import { deliveriesKeys } from "../deliveries.queries";

export type Schedule = DeliveryScheduleControllerFindResponse;

export type ScheduledLoad = Schedule["data"][number];

export const scheduleQueries = {
  /**
   * The loads on the road from `from` to `to`, both days included; one
   * customer's alone when `customerId` is given.
   */
  range: (
    organizationId: string,
    from: string,
    to: string,
    customerId?: string
  ) =>
    queryOptions({
      // Another week keeps the last one on screen until it arrives, so the
      // rows do not collapse and grow back.
      placeholderData: keepPreviousData,
      queryFn: async ({ signal }) => {
        const { data } = await DeliverySchedule.find({
          query: { customerId, from, to },
          signal,
          throwOnError: true,
        });

        return data;
      },
      // Under the lists' key, so whatever refreshes the board refreshes this.
      queryKey: [
        ...deliveriesKeys.organizationLists(organizationId),
        "schedule",
        from,
        to,
        customerId ?? null,
      ] as const,
      staleTime: 30 * 1000, // milliseconds
    }),
};
