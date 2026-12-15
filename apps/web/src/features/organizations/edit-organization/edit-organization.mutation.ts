import { Organizations } from "@roadvant/api-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { usersKeys } from "@/features/users/users.queries";

import { organizationsKeys } from "../organizations.queries";
import type { OrganizationFormValues } from "../shared/organization-form-schema";

type UseEditOrganizationProps = OrganizationFormValues & {
  organizationId: string;
};

export function useEditOrganization() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      logo,
      name,
      organizationId,
      slug,
      userId,
    }: UseEditOrganizationProps) => {
      const { data } = await Organizations.update({
        body: { logo: logo || null, name, slug, userId },
        path: { id: organizationId },
        throwOnError: true,
      });

      return data;
    },
    onError: (error) => {
      // Field-level failures are shown on the form itself, not as a toast.
      if (error.isValidationError) {
        return;
      }

      toast.error(error.message);
    },
    onSuccess: async (organization) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: organizationsKeys.all }),
        // Users list their organizations, so those rows are stale too.
        queryClient.invalidateQueries({ queryKey: usersKeys.all }),
      ]);

      toast.success(`${organization.name} has been updated.`);
    },
  });
}
