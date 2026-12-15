import { clsx } from "clsx";
import type { ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

/**
 * The type sizes and radius `styles.css` adds beyond Tailwind's scale. Without
 * them tailwind-merge reads `text-meta` as a colour and drops the text colour
 * beside it.
 */
const customFontSizes = [
  "caps",
  "meta",
  "control",
  "menu",
  "dialog-title",
  "title",
  "hero",
  "display",
] as const;

const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      radius: ["field"],
      text: [...customFontSizes],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function sleep(ms: number): Promise<void> {
  // oxlint-disable-next-line promise/avoid-new no-promise-executor-return
  return new Promise((resolve) => setTimeout(resolve, ms));
}
