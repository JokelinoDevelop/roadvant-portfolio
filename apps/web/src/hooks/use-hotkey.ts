import { useEffect, useEffectEvent } from "react";

type HotkeyOptions = {
  /** `⌘` on macOS, `Ctrl` elsewhere. */
  mod?: boolean;
  enabled?: boolean;
};

/**
 * Where a plain key belongs to something else: text entry, or an open
 * dialog, menu or listbox that handles its own keys.
 */
export function isKeyOwnedByFocus(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) {
    return false;
  }

  return (
    target.isContentEditable ||
    target.closest(
      'input, textarea, select, [contenteditable="true"], [role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"]'
    ) !== null
  );
}

/** Keys that also activate the focused button or link. */
const CONTROL_KEYS = new Set(["enter", " "]);

/**
 * Runs `onPress` for a document-level shortcut. Plain keys (`C`, `/`, `J`)
 * never fire while typing or inside a dialog or menu, and never with a
 * modifier held, so browser and OS shortcuts keep working. `mod` shortcuts
 * (`⌘K`) fire everywhere, as people expect from a command menu.
 */
export function useHotkey(
  key: string,
  onPress: (event: KeyboardEvent) => void,
  { mod = false, enabled = true }: HotkeyOptions = {}
) {
  const handlePress = useEffectEvent(onPress);

  useEffect(() => {
    if (!enabled) {
      return;
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.key.toLowerCase() !== key) {
        return;
      }

      const modHeld = event.metaKey || event.ctrlKey;

      if (mod) {
        if (!modHeld || event.altKey || event.shiftKey) {
          return;
        }
      } else if (
        modHeld ||
        event.altKey ||
        event.shiftKey ||
        isKeyOwnedByFocus(event.target) ||
        (CONTROL_KEYS.has(key) && isControl(event.target))
      ) {
        return;
      }

      event.preventDefault();
      handlePress(event);
    }

    document.addEventListener("keydown", handleKeyDown);

    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [key, mod, enabled]);
}

function isControl(target: EventTarget | null) {
  return (
    target instanceof HTMLElement &&
    target.closest('a, button, [role="button"], summary') !== null
  );
}
