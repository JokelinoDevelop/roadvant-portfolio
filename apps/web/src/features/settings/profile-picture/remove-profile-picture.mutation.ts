import { ProfilePicture } from "@roadvant/api-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { authKeys } from "@/features/auth/auth.queries";
import { teamKeys } from "@/features/team/team.queries";

export function useRemoveProfilePicture() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async () => {
      await ProfilePicture.remove({ throwOnError: true });
    },
    onError: (error) => {
      toast.error(error.message);
    },
    onSuccess: async () => {
      toast.success("Profile picture removed");

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: authKeys.session() }),
        queryClient.invalidateQueries({ queryKey: teamKeys.listsMembers() }),
      ]);
    },
  });
}
