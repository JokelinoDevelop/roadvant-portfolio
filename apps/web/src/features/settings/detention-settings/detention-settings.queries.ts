import { AccessorialSettings } from "@roadvant/api-client";
import { queryOptions } from "@tanstack/react-query";

const STALE_MS = 5 * 60 * 1000;

export const detentionSettingsKeys = {
  all: ["accessorial-settings"] as const,

  organization: (organizationId: string) =>
    [...detentionSettingsKeys.all, organizationId] as const,
};

export const detentionSettingsQueries = {
  organization: (organizationId: string) =>
    queryOptions({
      queryFn: async () => {
        const { data } = await AccessorialSettings.get({ throwOnError: true });

        return data;
      },
      queryKey: detentionSettingsKeys.organization(organizationId),
      staleTime: STALE_MS,
    }),
};
