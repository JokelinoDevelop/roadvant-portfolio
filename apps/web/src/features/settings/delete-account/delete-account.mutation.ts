import { AccountDeletion } from "@roadvant/api-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";

/**
 * Deletes the signed-in account with the emailed code. The API has already
 * ended every session, so the app leaves for sign-in in a fresh document.
 */
export function useDeleteAccount() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  return useMutation({
    mutationFn: async (code: string) => {
      await AccountDeletion.deleteOwnAccount({
        body: { code },
        throwOnError: true,
      });
    },
    onError: (error) => {
      toast.error(error.message);
    },
    onSuccess: async () => {
      await queryClient.cancelQueries();
      queryClient.clear();

      await navigate({
        reloadDocument: true,
        replace: true,
        search: { accountDeleted: true },
        to: "/",
      });
    },
  });
}
