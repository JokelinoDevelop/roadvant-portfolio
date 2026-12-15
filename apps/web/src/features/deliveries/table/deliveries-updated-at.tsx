import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useOrganizationTimeZone } from "@/features/organizations/use-organization-time-zone";
import { useNow } from "@/hooks/use-now";
import { formatCompactAge } from "@/lib/compact-age";
import { formatDateInZone, formatDateTimeInZone } from "@/lib/date-formatting";

type DeliveriesUpdatedAtProps = {
  value: string;
};

/**
 * Compact age ("4m", "2d") with the exact time in a tooltip. Until the client
 * clock is available it shows the absolute date, so SSR output stays stable.
 */
export function DeliveriesUpdatedAt({ value }: DeliveriesUpdatedAtProps) {
  const now = useNow(60_000);
  const timeZone = useOrganizationTimeZone();
  const exactLabel = formatDateTimeInZone(value, timeZone);

  const compact =
    now === null
      ? formatDateInZone(value, timeZone)
      : formatCompactAge(value, now, timeZone);

  return (
    <time className="tabular-nums" dateTime={value}>
      <Tooltip>
        <TooltipTrigger
          render={
            <button
              aria-label={`Last updated ${exactLabel}`}
              type="button"
              className="focus-visible:outline-ring text-muted-foreground cursor-help rounded-sm text-left whitespace-nowrap focus-visible:outline-2"
            />
          }
        >
          {compact}
        </TooltipTrigger>
        <TooltipContent>{exactLabel}</TooltipContent>
      </Tooltip>
    </time>
  );
}
