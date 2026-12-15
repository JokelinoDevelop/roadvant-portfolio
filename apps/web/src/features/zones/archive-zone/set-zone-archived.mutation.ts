import { Zones } from "@roadvant/api-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { zonesKeys } from "../zones.queries";

/** Archives a zone (trucks are no longer watched there) or restores it. */
export function useSetZoneArchived(organizationId: string) {
  const client = useQueryClient();

  return useMutation({
    mutationKey: zonesKeys.writes(organizationId),
    mutationFn: async (variables: { zoneId: string; archived: boolean }) => {
      const options = { path: { id: variables.zoneId }, throwOnError: true };

      const { data } = variables.archived
        ? await Zones.archive(options)
        : await Zones.unarchive(options);

      return data;
    },
    onError: (error) => {
      toast.error(error.message);
    },
    onSuccess: async (_zone, { archived }) => {
      await client.invalidateQueries({
        queryKey: zonesKeys.lists(organizationId),
      });

      toast.success(archived ? "Zone archived." : "Zone restored.");
    },
  });
}
