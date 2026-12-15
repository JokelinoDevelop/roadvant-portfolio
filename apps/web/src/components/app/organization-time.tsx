import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useOrganizationTimeZone } from "@/features/organizations/use-organization-time-zone";
import { useNow } from "@/hooks/use-now";
import {
  formatDateInZone,
  formatDateTimeInZone,
  formatShortDateTimeInZone,
  formatUnlabelledDateTimeInZone,
} from "@/lib/date-formatting";

/** An ISO-8601 instant as the API serializes it. */
type OrganizationTimeProps = { value: string };

type OrganizationDateTimeProps = OrganizationTimeProps & {
  /**
   * False where the zone is named once nearby, such as a column's header:
   * the zone then shows only on hover.
   */
  zone?: boolean;
};

/** A record's time in the organization's zone: "Nov 8, 2026, 3:04 PM CST". */
export function OrganizationDateTime({
  value,
  zone = true,
}: OrganizationDateTimeProps) {
  const timeZone = useOrganizationTimeZone();
  const labelled = formatDateTimeInZone(value, timeZone);

  return zone ? (
    <time dateTime={value}>{labelled}</time>
  ) : (
    <time dateTime={value} title={labelled}>
      {formatUnlabelledDateTimeInZone(value, timeZone)}
    </time>
  );
}

/** A record's day in the organization's zone, with the full time on hover. */
export function OrganizationDate({ value }: OrganizationTimeProps) {
  const timeZone = useOrganizationTimeZone();

  return (
    <time
      className="text-muted-foreground tabular-nums"
      dateTime={value}
      title={formatDateTimeInZone(value, timeZone)}
    >
      {formatDateInZone(value, timeZone)}
    </time>
  );
}

const RELATIVE_TICK_MS = 30_000;
const MINUTE_MS = 60_000;

/**
 * How long ago a record's time was, "2 min ago", with the exact time in the
 * organization's zone on hover or focus. Until the browser's clock is known
 * (the server render and hydration) it shows the short exact time instead.
 */
export function OrganizationRelativeTime({ value }: OrganizationTimeProps) {
  const timeZone = useOrganizationTimeZone();
  const now = useNow(RELATIVE_TICK_MS);
  const exact = formatDateTimeInZone(value, timeZone);
  const label =
    now === null
      ? formatShortDateTimeInZone(value, timeZone)
      : formatTimeAgo(value, now, timeZone);

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <time
            className="focus-visible:ring-ring/50 cursor-default rounded-sm outline-none focus-visible:ring-2"
            dateTime={value}
            // Focusable so keyboard users can reach the exact time.
            tabIndex={0}
          />
        }
      >
        {label}
        <span className="sr-only">, {exact}</span>
      </TooltipTrigger>
      <TooltipContent>{exact}</TooltipContent>
    </Tooltip>
  );
}

/** "just now", "4 min ago", "3 h ago", "2 d ago", then "Nov 8, 3:04 PM". */
function formatTimeAgo(value: string, now: number, timeZone: string) {
  const minutes = Math.floor((now - Date.parse(value)) / MINUTE_MS);

  if (minutes < 1) {
    return "just now";
  }

  if (minutes < 60) {
    return `${minutes} min ago`;
  }

  if (minutes < 24 * 60) {
    return `${Math.floor(minutes / 60)} h ago`;
  }

  if (minutes < 7 * 24 * 60) {
    return `${Math.floor(minutes / (24 * 60))} d ago`;
  }

  return formatShortDateTimeInZone(value, timeZone);
}
