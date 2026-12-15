import { DriverDeliveries } from "@roadvant/api-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { driverKeys } from "../driver.keys";

export type EquipmentNumbers = {
  truckNumber: string | null;
  trailerNumber: string | null;
};

/**
 * Saves the truck and trailer numbers of the driver's accepted assignment,
 * then refreshes the delivery and the lists that show them.
 */
export function useSetEquipmentNumbers(userId: string, requestId: string) {
  const client = useQueryClient();

  return useMutation({
    mutationFn: async (numbers: EquipmentNumbers) => {
      const { data } = await DriverDeliveries.setEquipmentNumbers({
        path: { requestId },
        body: numbers,
        throwOnError: true,
      });

      return data;
    },
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({
          queryKey: driverKeys.detail(userId, "deliveries", requestId),
        }),
        client.invalidateQueries({ queryKey: driverKeys.lists(userId) }),
      ]);
    },
  });
}
