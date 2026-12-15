import { useRouterState } from "@tanstack/react-router";
import { useEffect, useState } from "react";

import { cn } from "@/lib/utils";

/** A page that arrives sooner than this never shows the bar. */
const SHOW_AFTER_MS = 200;

/** How long the finished bar takes to fade; it resets once that is over. */
const FADE_MS = 300;

type Phase = "idle" | "loading" | "done";

/**
 * A hairline along the top of the window while a page is loading: it creeps
 * forward for as long as the router waits, then runs to the end and fades.
 * Most navigation is preloaded and commits at once, so the bar only appears
 * when there is something to wait for.
 */
export function NavigationProgress() {
  const isLoading = useRouterState({ select: (state) => state.isLoading });
  const [phase, setPhase] = useState<Phase>("idle");

  useEffect(() => {
    if (!isLoading) {
      return;
    }

    const show = setTimeout(() => setPhase("loading"), SHOW_AFTER_MS);

    return () => {
      clearTimeout(show);
      setPhase((current) => (current === "loading" ? "done" : current));
    };
  }, [isLoading]);

  useEffect(() => {
    if (phase !== "done") {
      return;
    }

    const reset = setTimeout(() => setPhase("idle"), FADE_MS);

    return () => clearTimeout(reset);
  }, [phase]);

  return (
    <div
      aria-hidden="true"
      className={cn(
        "bg-info pointer-events-none fixed inset-x-0 top-0 z-60 h-0.5 origin-left",
        phase === "idle" && "scale-x-0 opacity-0",
        // Fast at first, then ever slower: it never claims to be done.
        phase === "loading" &&
          "scale-x-90 opacity-100 transition-[scale] duration-[12s] ease-[cubic-bezier(0.05,0.8,0.1,1)]",
        phase === "done" &&
          "scale-x-100 opacity-0 transition-[scale,opacity] duration-300 ease-out"
      )}
    />
  );
}
