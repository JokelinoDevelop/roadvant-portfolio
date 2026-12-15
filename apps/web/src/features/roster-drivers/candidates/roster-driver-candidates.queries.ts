import { RosterDrivers } from "@roadvant/api-client";
import type { RosterDriversControllerListCandidatesData } from "@roadvant/api-client";
import { queryOptions } from "@tanstack/react-query";

import { rosterDriversKeys } from "../roster-drivers.queries";

/** Where drivers are and when they are free changes with loads and tracking. */
const CANDIDATES_REFRESH_MS = 60_000;

/** The pickup to rank for, as the API takes it. */
export type CandidatesPickup = NonNullable<
  RosterDriversControllerListCandidatesData["query"]
>;

export const rosterDriverCandidatesKeys = {
  all: (organizationId: string) =>
    [...rosterDriversKeys.organization(organizationId), "candidates"] as const,
  forPickup: (organizationId: string, pickup: CandidatesPickup) =>
    [...rosterDriverCandidatesKeys.all(organizationId), pickup] as const,
};

export const rosterDriverCandidatesQueries = {
  /**
   * Every current driver ranked for the pickup: a saved load's
   * (`deliveryId`) or a located point with its window. Under the roster's
   * organization key, so roster writes refresh it too.
   */
  forPickup: (organizationId: string, pickup: CandidatesPickup | null) =>
    queryOptions({
      queryKey: rosterDriverCandidatesKeys.forPickup(
        organizationId,
        pickup ?? {}
      ),
      enabled: pickup !== null,
      staleTime: CANDIDATES_REFRESH_MS,
      refetchInterval: CANDIDATES_REFRESH_MS,
      queryFn: async ({ signal }) => {
        const { data } = await RosterDrivers.listCandidates({
          query: pickup ?? {},
          signal,
          throwOnError: true,
        });

        return data;
      },
    }),
};
