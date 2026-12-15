import { useNavigate } from "@tanstack/react-router";
import {
  ArrowDown,
  ArrowUp,
  Check,
  Clock,
  FileCheck,
  History,
  Pencil,
  Trash2,
} from "lucide-react";

import { MoreMenuTrigger } from "@/components/app/more-menu-trigger";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";

import type { DeliveryStop } from "../deliveries.types";
import type { StopEditors } from "./stop-editors";
import { getStopDisplayName } from "./stop-format";

const REMOVE_BLOCKED_HINT = "Clear the recorded arrival and departure first.";

type StopMoreMenuProps = {
  stop: DeliveryStop;
  number: number;
  isFirst: boolean;
  isLast: boolean;
  editors: StopEditors;
  /** The stop's arrival, where the route replay opens; null before one. */
  replayAt: string | null;
  /** The driver left proof for this stop, shown on the Documents tab. */
  hasProof: boolean;
};

/**
 * One stop's actions behind a labelled "More": edit it, record or correct
 * its arrival and departure, see its proof, replay the route there, move it,
 * remove it.
 */
export function StopMoreMenu({
  stop,
  number,
  isFirst,
  isLast,
  editors,
  replayAt,
  hasProof,
}: StopMoreMenuProps) {
  const { canManage, canRecordProgress, isReordering } = editors;
  const name = getStopDisplayName(stop, number);
  const busy = editors.isBusy(stop.id);
  const hasRecordedProgress = Boolean(stop.arrivedAt || stop.departedAt);
  const removeHintId = `remove-hint-${stop.id}`;

  if (!(canManage || canRecordProgress || replayAt || hasProof)) {
    return null;
  }

  return (
    <DropdownMenu>
      <MoreMenuTrigger
        aria-label={`More actions for ${name}`}
        disabled={busy}
        size="xs"
      />
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Stop {number}</DropdownMenuLabel>
          {canManage ? (
            <DropdownMenuItem
              aria-label={`Edit stop ${number}`}
              disabled={busy}
              onClick={() => editors.editStop(stop)}
            >
              <Pencil aria-hidden="true" />
              Edit stop
            </DropdownMenuItem>
          ) : null}
          {canRecordProgress ? (
            <>
              <DropdownMenuItem
                aria-label={`${stop.arrivedAt ? "Correct" : "Record"} arrival at ${name}`}
                disabled={busy}
                onClick={() => editors.editProgress(stop.id, "arrival")}
              >
                <Check aria-hidden="true" />
                {stop.arrivedAt ? "Correct arrival" : "Record arrival manually"}
              </DropdownMenuItem>
              <DropdownMenuItem
                aria-label={`${stop.departedAt ? "Correct" : "Record"} departure at ${name}`}
                disabled={busy}
                onClick={() => editors.editProgress(stop.id, "departure")}
              >
                <Clock aria-hidden="true" />
                {stop.departedAt
                  ? "Correct departure"
                  : "Record departure manually"}
              </DropdownMenuItem>
            </>
          ) : null}
          <StopRecordItems hasProof={hasProof} replayAt={replayAt} />
        </DropdownMenuGroup>
        {canManage ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              aria-label={`Move stop ${number} up`}
              disabled={busy || isReordering || isFirst}
              onClick={() => editors.moveStop(stop.id, "up")}
            >
              <ArrowUp aria-hidden="true" />
              Move up
            </DropdownMenuItem>
            <DropdownMenuItem
              aria-label={`Move stop ${number} down`}
              disabled={busy || isReordering || isLast}
              onClick={() => editors.moveStop(stop.id, "down")}
            >
              <ArrowDown aria-hidden="true" />
              Move down
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              aria-describedby={hasRecordedProgress ? removeHintId : undefined}
              aria-label={`Remove stop ${number}`}
              disabled={busy || hasRecordedProgress}
              onClick={() => editors.removeStop(stop, number)}
              variant="destructive"
            >
              <Trash2 aria-hidden="true" />
              Remove stop
            </DropdownMenuItem>
            {hasRecordedProgress ? (
              <p
                className="text-muted-foreground px-2.5 py-1.5 text-xs"
                id={removeHintId}
              >
                {REMOVE_BLOCKED_HINT}
              </p>
            ) : null}
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

type StopRecordItemsProps = Pick<StopMoreMenuProps, "hasProof" | "replayAt">;

/** What was recorded at the stop: the driver's proof and the route there. */
function StopRecordItems({ hasProof, replayAt }: StopRecordItemsProps) {
  const navigate = useNavigate({ from: "/deliveries/$id" });

  return (
    <>
      {hasProof ? (
        <DropdownMenuItem
          onClick={() => {
            void navigate({
              resetScroll: false,
              search: (previous) => ({ ...previous, tab: "documents" }),
            });
          }}
        >
          <FileCheck aria-hidden="true" />
          View proof
        </DropdownMenuItem>
      ) : null}
      {replayAt ? (
        <DropdownMenuItem
          onClick={() => {
            void navigate({
              search: (previous) => ({
                ...previous,
                replayAt,
                tab: "overview",
              }),
            });
          }}
        >
          <History aria-hidden="true" />
          Replay the route here
        </DropdownMenuItem>
      ) : null}
    </>
  );
}
