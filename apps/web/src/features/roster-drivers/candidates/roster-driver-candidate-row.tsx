import { RadioGroupItem } from "@/components/ui/radio-group";
import { cn } from "@/lib/utils";

import type { RosterDriverCandidate } from "../roster-drivers.types";
import { candidateSentence, pickupWindowWarning } from "./candidate-labels";

type RosterDriverCandidateRowProps = {
  candidate: RosterDriverCandidate;
  id: string;
  selected: boolean;
  highlighted: boolean;
  timeZone: string;
  now: Date;
  onHighlight: (candidateId: string | null) => void;
};

/**
 * One driver in the ranked list: who, and in one sentence whether they are
 * free, how far from the pickup and how long the drive is. A driver who may
 * miss the pickup window says so under it.
 */
export function RosterDriverCandidateRow({
  candidate,
  id,
  selected,
  highlighted,
  timeZone,
  now,
  onHighlight,
}: RosterDriverCandidateRowProps) {
  const warning = pickupWindowWarning(candidate.feasibility);
  const detailId = `${id}-detail`;

  return (
    <label
      className={cn(
        "hover:bg-muted/60 flex cursor-pointer items-start gap-3 px-3 py-2.5 transition-colors",
        highlighted && "bg-muted/60",
        selected && "bg-selected hover:bg-selected"
      )}
      data-candidate-id={candidate.id}
      htmlFor={id}
    >
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">
          {candidate.name}
        </span>
        <span
          className="text-muted-foreground mt-0.5 block text-xs leading-relaxed"
          id={detailId}
        >
          {candidateSentence(candidate, timeZone, now)}
          {warning ? (
            <span
              className={cn(
                "block",
                candidate.feasibility === "late"
                  ? "text-destructive-text"
                  : "text-warning-text"
              )}
            >
              {warning}
            </span>
          ) : null}
        </span>
      </span>
      <RadioGroupItem
        aria-describedby={detailId}
        className="mt-0.5"
        id={id}
        onBlur={() => onHighlight(null)}
        onFocus={() => onHighlight(candidate.id)}
        value={candidate.id}
      />
    </label>
  );
}
