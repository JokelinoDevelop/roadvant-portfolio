import { OrganizationDeletion } from "@roadvant/api-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { organizationsKeys } from "../organizations.queries";

/** Emails the owner the code that confirms scheduling the deletion. */
export function useSendDeletionCode() {
  return useMutation({
    mutationFn: async () => {
      await OrganizationDeletion.sendCode({ throwOnError: true });
    },
    onError: (error) => {
      toast.error(error.message);
    },
    onSuccess: () => {
      toast.success("We emailed you a 6-digit code.");
    },
  });
}

/** Schedules the active organization for deletion in 30 days. */
export function useScheduleDeletion() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (confirmation: { name: string; code: string }) => {
      const { data } = await OrganizationDeletion.schedule({
        body: confirmation,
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

      toast.success("The organization is scheduled for deletion.");
    },
  });
}
