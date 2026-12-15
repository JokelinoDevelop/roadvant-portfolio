import { Zones } from "@roadvant/api-client";
import type { UpdateZoneDto } from "@roadvant/api-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { zonesKeys } from "../zones.queries";

export function useUpdateZone(organizationId: string) {
  const client = useQueryClient();

  return useMutation({
    mutationKey: zonesKeys.writes(organizationId),
    mutationFn: async (variables: { zoneId: string; body: UpdateZoneDto }) => {
      const { data } = await Zones.update({
        path: { id: variables.zoneId },
        body: variables.body,
        throwOnError: true,
      });

      return data;
    },
    onError: (error) => {
      toast.error(error.message);
    },
    onSuccess: async () => {
      await client.invalidateQueries({
        queryKey: zonesKeys.lists(organizationId),
      });

      toast.success("Zone saved.");
    },
  });
}
