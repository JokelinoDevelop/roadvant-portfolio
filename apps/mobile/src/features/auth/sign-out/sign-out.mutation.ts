import { useMutation } from "@tanstack/react-query";
import Toast from "react-native-toast-message";

import { prepareTrackingForSignOut } from "@/features/driver/tracking/tracking-runtime";
import { authClient } from "@/lib/auth-client";

/**
 * Stops this account's delivery recording and tries a bounded final upload,
 * then signs out. The Expo auth client clears the stored session before the
 * server request, so sign-out also completes offline; only a failure that
 * leaves the session in place is reported.
 */
export function useSignOut() {
  return useMutation({
    mutationFn: async () => {
      const accountId = authClient.$store.atoms.session.get().data?.user.id;

      if (accountId) {
        await prepareTrackingForSignOut(accountId);
      }

      const { error } = await authClient.signOut();

      if (error && authClient.$store.atoms.session.get().data) {
        throw new Error(
          error.message ?? "Unable to sign out. Please try again."
        );
      }
    },
    onError: (error) => {
      Toast.show({
        type: "error",
        text1: "Unable to sign out",
        text2: error.message,
      });
    },
  });
}
