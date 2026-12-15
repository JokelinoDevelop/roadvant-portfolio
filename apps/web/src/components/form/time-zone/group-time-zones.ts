const regionGroups = [
  {
    value: "America",
    prefixes: ["America", "US", "Canada", "Mexico", "Brazil", "Chile"],
  },
  { value: "Europe", prefixes: ["Europe"] },
  { value: "Asia", prefixes: ["Asia"] },
  { value: "Africa", prefixes: ["Africa"] },
  { value: "Australia & Pacific", prefixes: ["Australia", "Pacific"] },
  { value: "Atlantic & Indian Ocean", prefixes: ["Atlantic", "Indian"] },
  { value: "Polar regions", prefixes: ["Antarctica", "Arctic"] },
  { value: "UTC & other zones", prefixes: [] },
];

export type TimeZoneGroup = { value: string; items: string[] };

/**
 * The zones grouped for the picker: the suggested ones first, in the order
 * given, then every other zone under its region. A suggested zone is listed
 * once, at the top.
 */
export function groupTimeZones(
  values: readonly string[],
  suggested: readonly string[] = []
) {
  const groups: TimeZoneGroup[] = regionGroups.map(({ value }) => ({
    value,
    items: [],
  }));

  const available = new Set(values);
  const suggestedItems = suggested.filter((value) => available.has(value));
  const suggestedSet = new Set(suggestedItems);

  for (const value of values) {
    if (suggestedSet.has(value)) {
      continue;
    }

    const prefix = value.split("/")[0] ?? "";

    const index = regionGroups.findIndex(({ prefixes }) =>
      prefixes.includes(prefix)
    );

    groups[index === -1 ? groups.length - 1 : index]?.items.push(value);
  }

  return [{ value: "Suggested", items: [...suggestedSet] }, ...groups].filter(
    ({ items }) => items.length > 0
  );
}
