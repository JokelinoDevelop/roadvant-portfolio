import { useCallback, useSyncExternalStore } from "react";

const MOBILE_BREAKPOINT = 768;

/**
 * Whether the window is narrower than `breakpoint` (768 by default, the
 * `md` breakpoint). The server renders as wide.
 */
export function useIsMobile(breakpoint = MOBILE_BREAKPOINT) {
  return useMaxWidthQuery(breakpoint, getWideServerSnapshot);
}

/**
 * Like `useIsMobile`, but null on the server and while hydrating, when the
 * width is unknown. A view that differs on a phone renders both versions,
 * hidden by CSS, while this is null, so the server's first paint is already
 * right; once it is known only the version in use stays mounted.
 */
export function useIsMobileOnceKnown(breakpoint = MOBILE_BREAKPOINT) {
  return useMaxWidthQuery<boolean | null>(breakpoint, getUnknownServerSnapshot);
}

function useMaxWidthQuery<TServer extends boolean | null>(
  breakpoint: number,
  getServerSnapshot: () => TServer
) {
  const query = `(max-width: ${breakpoint - 1}px)`;

  const subscribe = useCallback(
    (onChange: () => void) => {
      const mediaQuery = window.matchMedia(query);
      mediaQuery.addEventListener("change", onChange);

      return () => mediaQuery.removeEventListener("change", onChange);
    },
    [query]
  );

  const getSnapshot = useCallback(
    () => window.matchMedia(query).matches,
    [query]
  );

  return useSyncExternalStore<boolean | TServer>(
    subscribe,
    getSnapshot,
    getServerSnapshot
  );
}

function getWideServerSnapshot() {
  return false;
}

function getUnknownServerSnapshot() {
  return null;
}
