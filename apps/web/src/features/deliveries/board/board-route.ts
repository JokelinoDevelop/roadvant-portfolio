import type { TimeState } from "@/components/app/time-state";

type LngLat = [longitude: number, latitude: number];

/** The selected load's stops in order, drawn as one line in its time state. */
export type BoardRoute = {
  deliveryId: string;
  tone: TimeState;
  stops: LngLat[];
};

/** How far each leg bows out, as a share of its length. */
const BOW = 0.12;
const SEGMENTS_PER_LEG = 16;

/**
 * A gently curved line through the stops: each leg is a quadratic curve
 * bowed to its left, so a route reads as a route and not as a ruler line.
 * No road routing; it only joins the stops in order.
 */
export function curvedRouteLine(stops: readonly LngLat[]): LngLat[] {
  const [first] = stops;

  if (!first) {
    return [];
  }

  const line: LngLat[] = [first];

  for (let index = 1; index < stops.length; index += 1) {
    const from = stops[index - 1];
    const to = stops[index];

    if (from && to) {
      line.push(...curvedLeg(from, to));
    }
  }

  return line;
}

/** The leg's points after `from`, ending at `to`. */
function curvedLeg(from: LngLat, to: LngLat): LngLat[] {
  const [x0, y0] = from;
  const [x1, y1] = to;
  // The midpoint pushed out along the leg's normal.
  const controlX = (x0 + x1) / 2 - (y1 - y0) * BOW;
  const controlY = (y0 + y1) / 2 + (x1 - x0) * BOW;
  const points: LngLat[] = [];

  for (let step = 1; step <= SEGMENTS_PER_LEG; step += 1) {
    const t = step / SEGMENTS_PER_LEG;
    const a = (1 - t) ** 2;
    const b = 2 * (1 - t) * t;
    const c = t ** 2;

    points.push([
      a * x0 + b * controlX + c * x1,
      a * y0 + b * controlY + c * y1,
    ]);
  }

  return points;
}
