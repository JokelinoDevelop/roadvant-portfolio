import { AccountDeletion } from "@roadvant/api-client";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";

/** Emails the code that confirms deleting the signed-in account. */
export function useSendDeletionCode() {
  return useMutation({
    mutationFn: async () => {
      await AccountDeletion.sendCode({ throwOnError: true });
    },
    onError: (error) => {
      toast.error(error.message);
    },
    onSuccess: () => {
      toast.success("We emailed you a 6-digit code.");
    },
  });
}
