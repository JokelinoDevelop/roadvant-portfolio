import { ProfilePicture } from "@roadvant/api-client";
import { useMutation } from "@tanstack/react-query";
import Toast from "react-native-toast-message";

import { authClient } from "@/lib/auth-client";

export function useRemoveProfilePicture() {
  return useMutation({
    mutationFn: async () => {
      await ProfilePicture.remove({ throwOnError: true });
    },
    onError: (error) => {
      Toast.show({
        type: "error",
        text1: "Profile picture not removed",
        text2: error.message,
      });
    },
    onSuccess: async () => {
      await authClient.$store.atoms.session
        .get()
        .refetch({ query: { disableCookieCache: true } });
    },
  });
}
