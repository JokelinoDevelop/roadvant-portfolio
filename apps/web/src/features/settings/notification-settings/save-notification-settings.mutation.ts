import { NotificationPreferences } from "@roadvant/api-client";
import type { UpdateNotificationPreferencesDto } from "@roadvant/api-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { notificationSettingsKeys } from "./notification-settings.queries";

export function useSaveNotificationSettings(organizationId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (settings: UpdateNotificationPreferencesDto) => {
      const { data } = await NotificationPreferences.update({
        body: settings,
        throwOnError: true,
      });

      return data;
    },
    onError: (error) => {
      toast.error(`Couldn't save notification settings: ${error.message}`);
    },
    onSuccess: (settings) => {
      toast.success("Notification settings saved");

      queryClient.setQueryData(
        notificationSettingsKeys.organization(organizationId),
        settings
      );
    },
  });
}
