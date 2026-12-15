import { useQuery } from "@tanstack/react-query";

import { teamsQueries } from "./teams.queries";

/**
 * The viewer's customer access. The protected layout prefetches it, so pages
 * read it without waiting; while it is missing (a failed prefetch) nothing is
 * assumed and pages render as usual.
 */
export function useCustomerAccess(organizationId: string) {
  const { data } = useQuery(teamsQueries.access(organizationId));

  return {
    /** Sees only their teams' customers. */
    restricted: data?.restricted === true,
    /** Sees only their teams' customers and is on no team: sees nothing. */
    onNoTeam: data?.restricted === true && data.teams.length === 0,
    teams: data?.teams ?? [],
  };
}
