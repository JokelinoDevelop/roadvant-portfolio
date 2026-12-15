import { Organizations } from "@roadvant/api-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { usersKeys } from "@/features/users/users.queries";
import { useIdempotencyKey } from "@/lib/use-idempotency-key";

import { organizationsKeys } from "../organizations.queries";
import type { OrganizationFormValues } from "../shared/organization-form-schema";

export function useCreateOrganization() {
  const queryClient = useQueryClient();

  const idempotency = useIdempotencyKey();

  return useMutation({
    mutationFn: async ({ name, slug, userId }: OrganizationFormValues) => {
      const { data } = await Organizations.create({
        body: {
          name,
          slug,
          userId,
        },
        headers: idempotency.headersFor({ name, slug, userId }),
        throwOnError: true,
      });

      // Only this submission is done; others in flight keep their keys.
      idempotency.forget({ name, slug, userId });

      return data;
    },
    onError: (error) => {
      toast.error(error.message);
    },
    onSuccess: async (organization) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: organizationsKeys.all }),
        // Users list their organizations, so those rows are stale too.
        queryClient.invalidateQueries({ queryKey: usersKeys.all }),
      ]);

      toast.success(`${organization.name} has been created.`);
    },
  });
}
