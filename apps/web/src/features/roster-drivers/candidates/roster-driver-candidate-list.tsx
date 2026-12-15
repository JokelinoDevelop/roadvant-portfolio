import { Search } from "lucide-react";
import { useId, useState } from "react";

import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group";
import { RadioGroup } from "@/components/ui/radio-group";
import { Skeleton } from "@/components/ui/skeleton";
import { useOrganizationTimeZone } from "@/features/organizations/use-organization-time-zone";
import { cn } from "@/lib/utils";

import type { RosterDriverCandidate } from "../roster-drivers.types";
import { RosterDriverCandidateRow } from "./roster-driver-candidate-row";

const SKELETON_ROWS = 4;

/** About six drivers; the rest scroll, or are a search away. */
const LIST_HEIGHT = "max-h-[21.5rem]";

/** Beside the map, so the dialog still fits a laptop screen. */
const COMPACT_LIST_HEIGHT = "max-h-40";

/** In a card opened from a row: about three drivers, the rest scroll. */
const CARD_LIST_HEIGHT = "max-h-64";

/** A roster this long is quicker to search than to scroll. */
const SEARCH_FROM = 7;

type RosterDriverCandidateListProps = {
  candidates: RosterDriverCandidate[];
  /** The picked driver, or "" while nobody is. */
  selectedId: string;
  /** Shorter, while the map is shown above it. */
  compact?: boolean;
  /** Shorter, inside a card opened from a row. */
  inCard?: boolean;
  disabled: boolean;
  highlightedId: string | null;
  onHighlight: (candidateId: string | null) => void;
  onSelect: (rosterDriverId: string) => void;
};

/**
 * The organization's drivers ranked for the pickup, free ones first, as one
 * keyboard-navigable choice. It informs and never decides: every driver can
 * be picked.
 */
export function RosterDriverCandidateList({
  candidates,
  selectedId,
  compact = false,
  inCard = false,
  disabled,
  highlightedId,
  onHighlight,
  onSelect,
}: RosterDriverCandidateListProps) {
  const idPrefix = useId();
  const timeZone = useOrganizationTimeZone();
  const [search, setSearch] = useState("");
  const now = new Date();
  const query = search.trim().toLowerCase();
  const tallHeight = inCard ? CARD_LIST_HEIGHT : LIST_HEIGHT;

  const shown = query
    ? candidates.filter(({ name }) => name.toLowerCase().includes(query))
    : candidates;

  return (
    <div className="space-y-2">
      {candidates.length >= SEARCH_FROM ? (
        <InputGroup>
          <InputGroupInput
            aria-label="Search drivers"
            disabled={disabled}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search drivers"
            type="search"
            value={search}
          />
          <InputGroupAddon align="inline-start">
            <Search aria-hidden="true" />
          </InputGroupAddon>
        </InputGroup>
      ) : null}
      {shown.length === 0 ? (
        <p className="text-muted-foreground rounded-lg border px-3 py-6 text-center text-sm">
          No driver matches “{search.trim()}”.
        </p>
      ) : (
        <RadioGroup
          aria-label="Our drivers, free ones first"
          className={cn(
            compact ? COMPACT_LIST_HEIGHT : tallHeight,
            // The list variant clips its corners; scrolling has to win.
            "overflow-y-auto!"
          )}
          disabled={disabled}
          // Hovering a row highlights its driver on the map.
          onMouseLeave={() => onHighlight(null)}
          onMouseOver={(event) => {
            const row =
              event.target instanceof Element
                ? event.target.closest<HTMLElement>("[data-candidate-id]")
                : null;

            onHighlight(row?.dataset.candidateId ?? null);
          }}
          onValueChange={(next) => onSelect(String(next))}
          value={selectedId || null}
          variant="list"
        >
          {shown.map((candidate) => (
            <RosterDriverCandidateRow
              candidate={candidate}
              highlighted={highlightedId === candidate.id}
              id={`${idPrefix}-${candidate.id}`}
              key={candidate.id}
              now={now}
              onHighlight={onHighlight}
              selected={selectedId === candidate.id}
              timeZone={timeZone}
            />
          ))}
        </RadioGroup>
      )}
    </div>
  );
}

/** Keeps the list's height while the ranking loads. */
export function RosterDriverCandidateListSkeleton() {
  return (
    <output
      aria-label="Ranking drivers"
      className={cn(
        LIST_HEIGHT,
        "block divide-y overflow-hidden rounded-lg border"
      )}
    >
      {Array.from({ length: SKELETON_ROWS }, (_, index) => (
        <div className="space-y-2 px-3 py-3" key={index}>
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-3 w-64 max-w-full" />
        </div>
      ))}
    </output>
  );
}
