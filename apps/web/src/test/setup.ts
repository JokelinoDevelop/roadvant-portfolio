import "@testing-library/jest-dom/vitest";
import { cleanup, configure } from "@testing-library/react";
import { afterEach, vi } from "vitest";

// findBy*/waitFor give up after 1 s by default, which a busy parallel run
// exceeds while a dialog renders; the same assertions pass in isolation.
configure({ asyncUtilTimeout: 3000 });

afterEach(() => {
  cleanup();
});

// jsdom has no matchMedia; the sidebar reads it to choose its mobile layout.
if (!window.matchMedia) {
  window.matchMedia = (query: string) => ({
    addEventListener: vi.fn(),
    addListener: vi.fn(),
    dispatchEvent: () => false,
    matches: false,
    media: query,
    onchange: null,
    removeEventListener: vi.fn(),
    removeListener: vi.fn(),
  });
}

// jsdom lacks these; cmdk measures its list and scrolls the active item.
if (globalThis.ResizeObserver === undefined) {
  globalThis.ResizeObserver = class {
    observe = vi.fn();
    unobserve = vi.fn();
    disconnect = vi.fn();
  };
}

Element.prototype.scrollIntoView ??= vi.fn();

// jsdom runs no animations. A scroll area asks an element for its own, so
// the method must exist; with it present Base UI would wait a frame for
// dialogs and menus to finish theirs, which its own switch turns off.
Element.prototype.getAnimations ??= () => [];
Object.assign(globalThis, { BASE_UI_ANIMATIONS_DISABLED: true });

// jsdom lacks reportError; deliberately survived failures report through it.
globalThis.reportError ??= vi.fn<typeof reportError>();

// jsdom has no layout, nor Range#getClientRects; map headers measure where
// their words are drawn, and find no words to keep clear of.
if (!("getClientRects" in Range.prototype)) {
  Object.defineProperty(Range.prototype, "getClientRects", {
    configurable: true,
    value: () => [],
  });
}
