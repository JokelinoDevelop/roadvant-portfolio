import { useEffect, useState } from "react";

/** A confirmation message that clears itself after `visibleMs`. */
export function useDoneMessage(visibleMs: number) {
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!message) {
      return;
    }

    const timeout = setTimeout(() => setMessage(null), visibleMs);

    return () => clearTimeout(timeout);
  }, [message, visibleMs]);

  return [message, setMessage] as const;
}
