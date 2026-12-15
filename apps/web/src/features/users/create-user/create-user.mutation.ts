import { Users } from "@roadvant/api-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { usersKeys } from "../users.queries";
import type { CreateUserBody } from "../users.types";

export function useCreateUser() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ email, name, role }: CreateUserBody) => {
      const { data } = await Users.createUser({
        body: {
          email,
          name,
          role,
        },
        throwOnError: true,
      });

      return data;
    },
    onError: (error) => {
      toast.error(error.message);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: usersKeys.all });

      toast.success(`A user has been created.`);
    },
  });
}
