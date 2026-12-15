import { useSyncExternalStore } from "react";

/** Tailwind's `xl` breakpoint, where detail pages show a side column. */
const WIDE_MEDIA_QUERY = "(min-width: 80rem)";

function subscribe(onChange: () => void) {
  const mediaQuery = window.matchMedia(WIDE_MEDIA_QUERY);
  mediaQuery.addEventListener("change", onChange);

  return () => mediaQuery.removeEventListener("change", onChange);
}

function getSnapshot() {
  return window.matchMedia(WIDE_MEDIA_QUERY).matches;
}

// The server cannot know the width: null until the first client render.
function getServerSnapshot() {
  return null;
}

/** Whether the viewport is xl or wider; null while hydrating, when it is unknown. */
export function useIsWideScreen(): boolean | null {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
