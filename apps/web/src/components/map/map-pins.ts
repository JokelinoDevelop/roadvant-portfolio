/**
 * The dot pins the navy maps place for a driver or a truck, as HTML markers.
 * A pin is a small dot in its state's colour; its name shows above it while
 * it is pointed at, focused or marked from the list beside the map. The ring
 * of space around the dot is part of the target, so a small dot is still
 * easy to hit. The caller adds the colour class.
 */
export const MAP_PIN_CLASSES =
  "group/pin border-background block size-3.5 cursor-pointer rounded-full border-2 shadow-md outline-none before:absolute before:-inset-2 before:rounded-full focus-visible:ring-3 focus-visible:ring-map-foreground/60";

/** Several pins in one place: a white dot that counts them. */
export const MAP_PIN_GROUP_CLASSES =
  "group/pin bg-background text-foreground flex h-5 min-w-5 cursor-pointer items-center justify-center rounded-full px-1 text-[11px] leading-none font-semibold tabular-nums shadow-md outline-none before:absolute before:-inset-1.5 before:rounded-full focus-visible:ring-3 focus-visible:ring-map-foreground/60";

const LABEL_CLASSES =
  "bg-background text-foreground pointer-events-none absolute bottom-full left-1/2 mb-1.5 -translate-x-1/2 rounded-md px-1.5 py-0.5 text-xs font-medium whitespace-nowrap opacity-0 shadow-md transition-opacity group-hover/pin:opacity-100 group-focus-visible/pin:opacity-100 group-data-emphasised/pin:opacity-100";

/** The name that shows above a pin; the pin's button carries it for screen readers. */
export function mapPinLabel(text: string) {
  const label = document.createElement("span");
  label.className = LABEL_CLASSES;
  label.setAttribute("aria-hidden", "true");
  label.textContent = text;

  return label;
}

/**
 * Rings a pin that is pointed at or selected, shows its name and lifts it
 * above the others; `selected` also reaches assistive technology.
 */
export function emphasiseMapPin(
  element: HTMLElement,
  { emphasised, selected }: { emphasised: boolean; selected: boolean }
) {
  element.classList.toggle("ring-3", emphasised);
  element.classList.toggle("ring-map-at-risk", emphasised);
  // Shows the pin's name.
  element.toggleAttribute("data-emphasised", emphasised);
  element.style.zIndex = emphasised ? "1" : "";
  element.setAttribute("aria-pressed", String(selected));
}
