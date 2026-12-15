import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { deliveriesKeys } from "@/features/deliveries/deliveries.queries";
import { organizationsKeys } from "@/features/organizations/organizations.queries";
import { authClient } from "@/lib/better-auth/auth-client";
import { toAuthError } from "@/lib/better-auth/to-auth-error";

import type { OrganizationSettingsValues } from "./organization-settings-form.options";

type UpdateOrganizationSettingsInput = {
  organizationId: string;
  values: OrganizationSettingsValues;
};

export function useUpdateOrganizationSettings() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      organizationId,
      values,
    }: UpdateOrganizationSettingsInput) => {
      const { data, error } = await authClient.organization.update({
        data: values,
        organizationId,
      });

      if (error) {
        throw toAuthError(error, "Couldn't save organization settings.");
      }

      return data;
    },
    onError: (error) => {
      toast.error(error.message);
    },
    onSuccess: async () => {
      toast.success("Organization settings saved");

      await queryClient.invalidateQueries({
        queryKey: organizationsKeys.loggedInUserOrganizations(),
      });

      // A time-zone change alters the server-computed "today" counts and views.
      await queryClient.invalidateQueries({
        queryKey: deliveriesKeys.lists(),
      });

      await queryClient.invalidateQueries({
        queryKey: [...deliveriesKeys.all, "live-positions"],
      });
    },
  });
}
