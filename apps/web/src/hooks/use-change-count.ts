import { useState } from "react";

/**
 * How many times `value` has changed since it was first known: 0 until then.
 * Used as a `key` to replay an animation on a change without playing it for
 * the value the page arrived with, or for one that only finished loading.
 */
export function useChangeCount(value: number | undefined) {
  const [seen, setSeen] = useState(value);
  const [changes, setChanges] = useState(0);

  if (!Object.is(seen, value)) {
    setSeen(value);

    if (seen !== undefined) {
      setChanges(changes + 1);
    }
  }

  return changes;
}
