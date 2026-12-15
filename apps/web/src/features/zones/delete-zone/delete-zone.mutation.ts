import { Zones } from "@roadvant/api-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { zonesKeys } from "../zones.queries";

/** Deletes a zone for good, with the record of trucks' visits to it. */
export function useDeleteZone(organizationId: string) {
  const client = useQueryClient();

  return useMutation({
    mutationKey: zonesKeys.writes(organizationId),
    mutationFn: async (zoneId: string) => {
      await Zones.delete({ path: { id: zoneId }, throwOnError: true });
    },
    onError: (error) => {
      toast.error(`Couldn't delete the zone: ${error.message}`);
    },
    onSuccess: async () => {
      await client.invalidateQueries({
        queryKey: zonesKeys.lists(organizationId),
      });

      toast.success("Zone deleted.");
    },
  });
}
