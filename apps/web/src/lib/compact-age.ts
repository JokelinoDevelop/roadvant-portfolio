/**
 * "now", "4m", "3h", "2d", then "Nov 8" in `timeZone`: how long ago a record
 * changed, for the deliveries list and the notification inbox.
 */
export function formatCompactAge(value: string, now: number, timeZone: string) {
  const minutes = Math.floor((now - Date.parse(value)) / 60_000);

  if (minutes < 1) {
    return "now";
  }

  if (minutes < 60) {
    return `${minutes}m`;
  }

  if (minutes < 24 * 60) {
    return `${Math.floor(minutes / 60)}h`;
  }

  if (minutes < 7 * 24 * 60) {
    return `${Math.floor(minutes / (24 * 60))}d`;
  }

  return new Intl.DateTimeFormat("en-US", {
    day: "numeric",
    month: "short",
    timeZone,
  }).format(new Date(value));
}
