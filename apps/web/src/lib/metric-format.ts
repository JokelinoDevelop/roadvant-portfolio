const MINUTES_PER_HOUR = 60;
const EMPTY = "—";

/** `null` means there was nothing to measure, which is not the same as 0%. */
export function formatPercent(value: number | null): string {
  return value === null ? EMPTY : `${value}%`;
}

/** 95 → "1h 35m", 120 → "2h"; under an hour shows minutes only. */
export function formatMinutes(value: number | null): string {
  if (value === null) {
    return EMPTY;
  }

  const total = Math.round(value);
  const hours = Math.floor(total / MINUTES_PER_HOUR);
  const minutes = total % MINUTES_PER_HOUR;

  if (hours === 0) {
    return `${minutes}m`;
  }

  return minutes === 0 ? `${hours}h` : `${hours}h ${minutes}m`;
}

export function formatMiles(value: number): string {
  return `${Math.round(value).toLocaleString("en-US")} mi`;
}
