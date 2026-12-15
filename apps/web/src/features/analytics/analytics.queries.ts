import { Analytics } from "@roadvant/api-client";
import { keepPreviousData, queryOptions } from "@tanstack/react-query";

import type { AnalyticsDateRange } from "./analytics.types";

export const analyticsKeys = {
  all: ["analytics"] as const,
  organization: (organizationId: string) =>
    [...analyticsKeys.all, organizationId] as const,
  reports: (organizationId: string) =>
    [...analyticsKeys.organization(organizationId), "report"] as const,
  report: (organizationId: string, range: AnalyticsDateRange) =>
    [...analyticsKeys.reports(organizationId), range] as const,
};

export const analyticsQueries = {
  report: (organizationId: string, range: AnalyticsDateRange) =>
    queryOptions({
      queryKey: analyticsKeys.report(organizationId, range),
      staleTime: 60_000,
      // Switching presets keeps the last report on screen, dimmed, instead of
      // flashing back to a skeleton.
      placeholderData: keepPreviousData,
      queryFn: async ({ signal }) => {
        const { data } = await Analytics.get({
          query: range,
          signal,
          throwOnError: true,
        });

        return data;
      },
    }),
};
