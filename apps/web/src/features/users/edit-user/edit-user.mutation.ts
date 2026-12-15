import { Users } from "@roadvant/api-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { organizationsKeys } from "@/features/organizations/organizations.queries";

import { usersKeys } from "../users.queries";
import type { UpdateUserBody } from "../users.types";

type UseEditUserProps = {
  id: string;
  body: UpdateUserBody;
};

export function useEditUser() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, body }: UseEditUserProps) => {
      const { data } = await Users.updateUserById({
        body,
        path: { id },
        throwOnError: true,
      });

      return data;
    },
    onError: (error) => {
      toast.error(error.message);
    },
    onSuccess: async (user) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: usersKeys.all }),
        // Organizations show their owner and members, so those are stale too.
        queryClient.invalidateQueries({ queryKey: organizationsKeys.all }),
      ]);

      toast.success(`${user.name} has been updated.`);
    },
  });
}
