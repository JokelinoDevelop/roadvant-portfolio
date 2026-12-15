import { ApiError, DriverCheckIns } from "@roadvant/api-client";
import type { AnswerCheckInDto } from "@roadvant/api-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { driverKeys } from "../driver.keys";

export type CheckInAnswerInput = { checkInId: string } & AnswerCheckInDto;

/**
 * Sends the driver's answer. The caller keeps the `commandId` and resends
 * the same one on retry, so an answer that reached the server before the
 * connection dropped records once. A closed check-in (409) or a lost
 * assignment (404) refreshes the open check-in, which then disappears.
 */
export function useAnswerCheckIn(userId: string, requestId: string) {
  const client = useQueryClient();
  const queryKey = driverKeys.checkIn(userId, requestId);

  return useMutation({
    mutationFn: async ({ checkInId, ...answer }: CheckInAnswerInput) => {
      const { data } = await DriverCheckIns.answer({
        path: { requestId, checkInId },
        body: answer,
        throwOnError: true,
      });

      return data;
    },
    onSuccess: () => {
      client.setQueryData(queryKey, null);
    },
    onError: (error) => {
      if (error instanceof ApiError && [404, 409].includes(error.status)) {
        void client.invalidateQueries({ queryKey });
      }
    },
  });
}
