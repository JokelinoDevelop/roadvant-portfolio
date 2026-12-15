import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useNow } from "@/hooks/use-now";
import { formatTimeInZone } from "@/lib/date-formatting";
import { cn } from "@/lib/utils";

/** Past this, the feed reads as stale rather than live. */
const STALE_AFTER_MS = 15 * 60_000;

type LiveIndicatorProps = {
  /** The last location update, as an ISO instant. */
  updatedAt: string;
  /** The zone the exact time is shown in. */
  timeZone: string;
  /** `dark` on the navy map, `light` on cards. */
  surface?: "dark" | "light";
  className?: string;
};

/**
 * A pulsing dot and "Live". The last update's time shows on hover or focus;
 * after 15 minutes without one the dot turns amber and says so.
 */
export function LiveIndicator({
  updatedAt,
  timeZone,
  surface = "light",
  className,
}: LiveIndicatorProps) {
  const now = useNow(30_000);
  const ageMs = now === null ? null : now - Date.parse(updatedAt);
  const stale = ageMs !== null && ageMs >= STALE_AFTER_MS;
  const clockTime = formatTimeInZone(updatedAt, timeZone);

  const detail =
    ageMs === null
      ? `Last location update at ${clockTime}`
      : `Last location update ${formatAge(ageMs)} ago, at ${clockTime}`;

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <span
            className={cn(
              "focus-visible:ring-ring/50 inline-flex cursor-default items-center gap-1.5 rounded-sm text-xs font-medium outline-none focus-visible:ring-2",
              surface === "dark"
                ? "text-map-foreground"
                : "text-muted-foreground",
              className
            )}
            // Focusable so keyboard users can reach the exact time.
            tabIndex={0}
          />
        }
      >
        <span
          aria-hidden="true"
          className={cn(
            "motion-safe:animate-live-pulse size-[7px] shrink-0 rounded-full",
            surface === "dark"
              ? "bg-map-on-time text-map-on-time"
              : "bg-success text-success",
            stale &&
              (surface === "dark"
                ? "bg-map-stale motion-safe:animate-none"
                : "bg-warning motion-safe:animate-none")
          )}
        />
        {stale && ageMs !== null ? `No update for ${formatAge(ageMs)}` : "Live"}
        <span className="sr-only">. {detail}</span>
      </TooltipTrigger>
      <TooltipContent side="bottom">{detail}</TooltipContent>
    </Tooltip>
  );
}

/** "4 min", "1 h 5 min". */
function formatAge(ageMs: number) {
  const minutes = Math.max(0, Math.floor(ageMs / 60_000));

  if (minutes < 60) {
    return `${minutes} min`;
  }

  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;

  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
}
