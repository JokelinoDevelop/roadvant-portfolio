/** How an on-time rate reads at a glance; always shown with its label. */
export type OnTimeTone = "good" | "watch" | "behind";

const GOOD_FROM = 95;
const WATCH_FROM = 85;

/** `null` (nothing measured) has no tone. */
export function onTimeTone(percent: number | null): OnTimeTone | null {
  if (percent === null) {
    return null;
  }

  if (percent >= GOOD_FROM) {
    return "good";
  }

  return percent >= WATCH_FROM ? "watch" : "behind";
}

export const onTimeToneLabels: Record<OnTimeTone, string> = {
  behind: "Behind",
  good: "On track",
  watch: "Watch",
};

/** Soft chip for readable text, e.g. a table pill. */
export const onTimeToneChip: Record<OnTimeTone, string> = {
  behind: "bg-destructive-soft text-destructive-text",
  good: "bg-success-soft text-success-text",
  watch: "bg-warning-soft text-warning-text",
};
