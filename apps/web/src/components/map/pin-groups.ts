/** A pin and where it lands on the screen, in pixels. */
export type PinPoint = { id: string; x: number; y: number };

/** About a pin's size: pins closer than this would cover each other. */
const PIN_REACH = { x: 18, y: 18 };

/**
 * Sorts pins into groups that would overlap on screen, so each group draws
 * as one marker. A pin joins the first group whose first pin is within a
 * pin's size of it, so the result follows the order given and is stable
 * between redraws of the same view.
 */
export function groupPins(points: readonly PinPoint[]): string[][] {
  const groups: { anchor: PinPoint; ids: string[] }[] = [];

  for (const point of points) {
    const near = groups.find(
      ({ anchor }) =>
        Math.abs(anchor.x - point.x) < PIN_REACH.x &&
        Math.abs(anchor.y - point.y) < PIN_REACH.y
    );

    if (near) {
      near.ids.push(point.id);
    } else {
      groups.push({ anchor: point, ids: [point.id] });
    }
  }

  return groups.map(({ ids }) => ids);
}
