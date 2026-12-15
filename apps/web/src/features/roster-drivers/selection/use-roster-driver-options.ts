import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useDebounce } from "use-debounce";

import { rosterDriverCandidatesQueries } from "../candidates/roster-driver-candidates.queries";
import type { CandidatesPickup } from "../candidates/roster-driver-candidates.queries";
import { rosterDriversQueries } from "../roster-drivers.queries";
import type {
  RosterDriverCandidate,
  RosterDriverListItem,
} from "../roster-drivers.types";
import type { SelectedRosterDriver } from "./roster-driver-selector";

/** A ranked driver as an option, with what the hint and selection need. */
export type RankedOption = SelectedRosterDriver & {
  candidate: RosterDriverCandidate;
};

function toRankedOption(candidate: RosterDriverCandidate): RankedOption {
  return {
    id: candidate.id,
    name: candidate.name,
    // The ranking lists current drivers only.
    archivedAt: null,
    truckNumber: candidate.truckNumber,
    trailerNumber: candidate.trailerNumber,
    availability: candidate.availability,
    candidate,
  };
}

/** Ranked drivers whose name or equipment matches the typed search, best first. */
function matchingCandidates(
  candidates: RosterDriverCandidate[],
  search: string
) {
  const needle = search.trim().toLowerCase();

  if (!needle) {
    return candidates;
  }

  return candidates.filter((candidate) =>
    [candidate.name, candidate.truckNumber, candidate.trailerNumber].some(
      (field) => field?.toLowerCase().includes(needle)
    )
  );
}

/**
 * The selector's options: drivers ranked for the pickup, filtered by the
 * typed search, while a ranking is available; otherwise the roster searched
 * by name, a page at a time. `ranking` says which, and why not ranked.
 */
export function useRosterDriverOptions(
  organizationId: string,
  pickup: CandidatesPickup | null,
  search: string
) {
  const [debouncedSearch] = useDebounce(search.trim(), 300);

  const query = useInfiniteQuery(
    rosterDriversQueries.infiniteAssignable(organizationId, debouncedSearch)
  );

  const candidates = useQuery(
    rosterDriverCandidatesQueries.forPickup(organizationId, pickup)
  );

  const ranked = candidates.data?.pickup ? candidates.data.data : null;
  const searching = !ranked && search.trim() !== debouncedSearch;

  const options: (RosterDriverListItem | RankedOption)[] = ranked
    ? matchingCandidates(ranked, search).map(toRankedOption)
    : (searching ? [] : (query.data?.pages ?? [])).flatMap((page) => page.data);

  return {
    options,
    query,
    searching,
    ranking: {
      ranked: ranked !== null,
      located: pickup !== null && candidates.data?.pickup !== null,
      failed: candidates.isError,
    },
  };
}
