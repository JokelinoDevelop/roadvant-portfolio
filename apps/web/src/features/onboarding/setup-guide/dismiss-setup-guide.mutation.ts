import { OrganizationSetup } from "@roadvant/api-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { setupGuideKeys } from "./setup-guide.queries";

export function useDismissSetupGuide(organizationId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async () => {
      const { data } = await OrganizationSetup.dismiss({ throwOnError: true });

      return data;
    },
    onError: (error) => {
      toast.error(error.message);
    },
    onSuccess: (progress) => {
      // The response is the organization's new progress, dismissal included.
      queryClient.setQueryData(
        setupGuideKeys.progress(organizationId),
        progress
      );
    },
  });
}
