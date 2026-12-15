import { useCallback, useMemo, useRef } from "react";

import { randomUuid } from "@/lib/random-uuid";

/**
 * `Idempotency-Key` headers for one create mutation, per user action.
 *
 * A repeat of the same submission (the user presses Save again after a
 * timeout, or double-clicks) reuses its key, so the server replays the first
 * response instead of creating a second record. Editing the form first gives
 * the new content a new key, since the server refuses a key reused with a
 * different body. A success forgets that submission's key, so creating the
 * same thing again on purpose is a new action; submissions still in flight
 * keep theirs. The server replays only successes, so a refused submission
 * (fixed elsewhere, then resent) runs again under the same key.
 *
 * Keys live as long as the component that owns the mutation hook.
 */
export function useIdempotencyKey() {
  const keys = useRef(new Map<string, string>());

  const headersFor = useCallback(<TSubmission>(submission: TSubmission) => {
    const content = contentOf(submission);
    let key = keys.current.get(content);

    if (!key) {
      key = randomUuid();
      keys.current.set(content, key);
    }

    return { "Idempotency-Key": key };
  }, []);

  const forget = useCallback(<TSubmission>(submission: TSubmission) => {
    keys.current.delete(contentOf(submission));
  }, []);

  return useMemo(() => ({ headersFor, forget }), [headersFor, forget]);
}

function contentOf<TSubmission>(submission: TSubmission) {
  return JSON.stringify(submission) ?? "";
}
