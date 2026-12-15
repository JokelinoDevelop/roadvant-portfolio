/** Two initials for an avatar: "Hearthland Retail Supply" → "HR". */
export function initialsOf(name: string) {
  const words = name.trim().split(/\s+/u).filter(Boolean);

  return words
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? "")
    .join("");
}

/** A customer or carrier picked for the new load: enough to show and send. */
export type PickedRecord = {
  id: string;
  name: string;
  /** One line about it, e.g. a carrier's MC and DOT numbers. */
  detail?: string;
};
