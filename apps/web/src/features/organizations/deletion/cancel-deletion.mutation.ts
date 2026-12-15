import { OrganizationDeletion } from "@roadvant/api-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { organizationsKeys } from "../organizations.queries";

/** Cancels the active organization's scheduled deletion, unlocking it. */
export function useCancelDeletion() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async () => {
      const { data } = await OrganizationDeletion.cancel({
        throwOnError: true,
      });

      return data;
    },
    onError: (error) => {
      toast.error(error.message);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: organizationsKeys.loggedInUserOrganizations(),
      });

      toast.success("Deletion cancelled. The organization is unlocked.");
    },
  });
}
