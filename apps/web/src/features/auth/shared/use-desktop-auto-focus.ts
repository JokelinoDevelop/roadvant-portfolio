import { useEffect } from "react";

/**
 * Puts the cursor in a page's first field on arrival, on devices with a
 * keyboard and pointer. A touch screen is left alone: focusing there opens
 * the on-screen keyboard over a page the user has not read yet.
 */
export function useDesktopAutoFocus(fieldId: string) {
  useEffect(() => {
    if (window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
      document.querySelector<HTMLElement>(`#${CSS.escape(fieldId)}`)?.focus();
    }
  }, [fieldId]);
}
