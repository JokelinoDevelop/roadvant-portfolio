import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { authKeys } from "@/features/auth/auth.queries";
import { authClient } from "@/lib/better-auth/auth-client";
import { toAuthError } from "@/lib/better-auth/to-auth-error";

import type { ProfileSettingsValues } from "./profile-settings-form.options";

export function useUpdateProfile() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (values: ProfileSettingsValues) => {
      const { data, error } = await authClient.updateUser(values);

      if (error) {
        throw toAuthError(error, "Couldn't save your profile.");
      }

      return data;
    },
    onError: (error) => {
      toast.error(error.message);
    },
    onSuccess: async () => {
      toast.success("Profile saved");
      await queryClient.invalidateQueries({ queryKey: authKeys.session() });
    },
  });
}
