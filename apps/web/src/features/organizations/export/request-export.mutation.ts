import { OrganizationExport } from "@roadvant/api-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { organizationExportKeys } from "./organization-export.queries";

/** Starts preparing an export of the active organization's records. */
export function useRequestExport(organizationId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async () => {
      const { data } = await OrganizationExport.request({ throwOnError: true });

      return data;
    },
    onError: (error) => {
      toast.error(error.message);
    },
    onSuccess: (latest) => {
      queryClient.setQueryData(
        organizationExportKeys.latest(organizationId),
        latest
      );

      toast.success("Preparing your export. We’ll email you when it’s ready.");
    },
  });
}
