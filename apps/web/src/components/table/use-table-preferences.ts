import type { VisibilityState } from "@tanstack/react-table";
import { useEffect, useState } from "react";
import { z } from "zod";

const preferencesSchema = z.object({
  density: z.enum(["comfortable", "compact"]),
  hidden: z.array(z.string()),
});

type Preferences = z.infer<typeof preferencesSchema>;

function readPreferences(key: string): Preferences | undefined {
  try {
    const stored = localStorage.getItem(key);
    if (stored) {
      return preferencesSchema.safeParse(JSON.parse(stored)).data;
    }
  } catch {
    // Storage can be unavailable, or the entry can be malformed.
  }
  return undefined;
}

/** Each list owns a stable key. Embedded tables without Display stay local. */
export function useTablePreferences(list?: string) {
  const key = list ? `roadvant:table:${list}:v1` : undefined;
  const [density, setDensity] = useState<Preferences["density"]>("comfortable");
  const [columnVisibility, setColumnVisibility] = useState<VisibilityState>({});
  const [loadedKey, setLoadedKey] = useState<string>();

  // Hydrate after the first render so the server and browser agree.
  useEffect(() => {
    if (!key) {
      return;
    }
    const saved = readPreferences(key);
    setDensity(saved?.density ?? "comfortable");
    setColumnVisibility(
      Object.fromEntries((saved?.hidden ?? []).map((id) => [id, false]))
    );
    setLoadedKey(key);
  }, [key]);

  useEffect(() => {
    if (!key || loadedKey !== key) {
      return;
    }
    const hidden = Object.keys(columnVisibility).filter(
      (id) => !columnVisibility[id]
    );
    try {
      if (density === "comfortable" && hidden.length === 0) {
        localStorage.removeItem(key);
      } else {
        localStorage.setItem(key, JSON.stringify({ density, hidden }));
      }
    } catch {
      // Changes still work for this visit when storage is blocked or full.
    }
  }, [columnVisibility, density, key, loadedKey]);

  return {
    columnVisibility,
    setColumnVisibility,
    density: { value: density, onChange: setDensity },
  };
}
