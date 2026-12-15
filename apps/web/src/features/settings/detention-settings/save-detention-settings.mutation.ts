import { AccessorialSettings } from "@roadvant/api-client";
import type { AccessorialSettingsDto } from "@roadvant/api-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { accessorialsKeys } from "@/features/deliveries/accessorials/accessorials.queries";

import { detentionSettingsKeys } from "./detention-settings.queries";

export function useSaveDetentionSettings(organizationId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (settings: AccessorialSettingsDto) => {
      const { data } = await AccessorialSettings.save({
        body: settings,
        throwOnError: true,
      });

      return data;
    },
    onError: (error) => {
      toast.error(error.message);
    },
    onSuccess: async (settings) => {
      toast.success("Detention settings saved");

      queryClient.setQueryData(
        detentionSettingsKeys.organization(organizationId),
        settings
      );

      // Review cards show the current rules and each stop's wait under them.
      await queryClient.invalidateQueries({
        queryKey: accessorialsKeys.organization(organizationId),
      });
    },
  });
}
