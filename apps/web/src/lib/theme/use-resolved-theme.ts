import { useSyncExternalStore } from "react";

type ResolvedTheme = "light" | "dark";

/**
 * The theme the document is drawn in right now, following the class the
 * ThemeProvider sets on `<html>` — including system changes. For browser-only
 * code that paints outside CSS, such as a map; the server snapshot is light.
 */
export function useResolvedTheme(): ResolvedTheme {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);

  observer.observe(document.documentElement, {
    attributeFilter: ["class"],
    attributes: true,
  });

  return () => observer.disconnect();
}

function getSnapshot(): ResolvedTheme {
  return document.documentElement.classList.contains("dark") ? "dark" : "light";
}

function getServerSnapshot(): ResolvedTheme {
  return "light";
}
