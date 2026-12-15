import { AccountDeletion } from "@roadvant/api-client";
import { onlineManager, useMutation } from "@tanstack/react-query";
import Toast from "react-native-toast-message";

import { useSignOut } from "@/features/auth/sign-out/sign-out.mutation";
import { writeCachedAcceptance } from "@/features/legal/legal-acceptance-cache";

function requireConnection() {
  if (!onlineManager.isOnline()) {
    throw new Error("You're offline. Reconnect and try again.");
  }
}

/** Emails the code that confirms deleting the driver's account. */
export function useSendDeletionCode() {
  return useMutation({
    mutationFn: async () => {
      requireConnection();
      await AccountDeletion.sendCode({ throwOnError: true });
    },
  });
}

/**
 * Deletes the account with the emailed code, then signs out through the usual
 * path, which stops location recording and uploads what it can first. The
 * API has already ended every session and removed this phone's push token.
 */
export function useDeleteAccount(userId: string) {
  const signOut = useSignOut();

  return useMutation({
    mutationFn: async (code: string) => {
      requireConnection();

      await AccountDeletion.deleteOwnAccount({
        body: { code },
        throwOnError: true,
      });
    },
    onSuccess: async () => {
      await writeCachedAcceptance(userId, false);

      Toast.show({
        type: "success",
        text1: "Your account has been deleted",
        text2: "Your personal data is being erased now.",
      });

      signOut.mutate();
    },
  });
}
