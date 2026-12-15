import { NotificationPreferences } from "@roadvant/api-client";
import { queryOptions } from "@tanstack/react-query";

const STALE_MS = 5 * 60 * 1000;

export const notificationSettingsKeys = {
  all: ["notification-preferences"] as const,

  organization: (organizationId: string) =>
    [...notificationSettingsKeys.all, organizationId] as const,
};

export const notificationSettingsQueries = {
  /**
   * The signed-in user's choices and email hours in the active organization,
   * defaults filled in.
   */
  organization: (organizationId: string) =>
    queryOptions({
      queryFn: async () => {
        const { data } = await NotificationPreferences.get({
          throwOnError: true,
        });

        return data;
      },
      queryKey: notificationSettingsKeys.organization(organizationId),
      staleTime: STALE_MS,
    }),
};
