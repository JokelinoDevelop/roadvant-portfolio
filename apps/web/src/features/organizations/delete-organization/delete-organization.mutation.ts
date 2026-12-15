import { Organizations } from "@roadvant/api-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { authKeys } from "@/features/auth/auth.queries";
import { usersKeys } from "@/features/users/users.queries";

import { organizationsKeys } from "../organizations.queries";

type UseDeleteOrganizationProps = {
  organizationId: string;
  name: string;
};

export function useDeleteOrganization() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ organizationId }: UseDeleteOrganizationProps) => {
      const { data } = await Organizations.remove({
        path: {
          id: organizationId,
        },
        throwOnError: true,
      });

      return data;
    },
    onError: (error) => {
      toast.error(error.message);
    },
    onSuccess: async (_data, { name }) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: organizationsKeys.all }),
        // Deleting the active organization clears `activeOrganizationId` on the
        // session, so the cached session is stale too.
        queryClient.invalidateQueries({ queryKey: authKeys.session() }),
        // Users list their organizations, so those rows are stale too.
        queryClient.invalidateQueries({ queryKey: usersKeys.all }),
      ]);

      // The API erases the data in the background, so it is not gone yet.
      toast.success(`${name} is being deleted.`);
    },
  });
}
