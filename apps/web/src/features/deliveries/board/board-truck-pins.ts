import {
  MAP_PIN_CLASSES,
  MAP_PIN_GROUP_CLASSES,
  mapPinLabel,
} from "@/components/map/map-pins";

import { stoppedText } from "../shared/stopped-label";
import type { BoardTruck } from "./board-map.types";

/** Marks a truck's pin, so the map's own pointer handlers leave it alone. */
const PIN_ATTRIBUTE = "data-board-pin";

/** Whether a pointer event's target is a truck's pin or inside one. */
export function isOnPin(target: EventTarget | null) {
  return (
    target instanceof Element && target.closest(`[${PIN_ATTRIBUTE}]`) !== null
  );
}

/** A truck's name on the map: its load, and how long it has stood still. */
function truckLabel(truck: BoardTruck) {
  return truck.stoppedMinutes
    ? `${truck.loadNumber} · ${stoppedText(truck.stoppedMinutes)}`
    : truck.loadNumber;
}

/** A dot in the colour of how fresh the truck's position is, named on demand. */
export function truckPinElement(truck: BoardTruck) {
  const button = document.createElement("button");
  const label = truckLabel(truck);

  button.type = "button";
  button.className = `${MAP_PIN_CLASSES} ${truck.live ? "bg-success dark:bg-map-on-time" : "bg-warning dark:bg-map-stale"}`;
  button.setAttribute(PIN_ATTRIBUTE, "");
  button.setAttribute("aria-label", label);
  button.append(mapPinLabel(label));

  return button;
}

/** One pin for trucks that would cover each other: how many, named on demand. */
export function truckGroupElement(trucks: readonly BoardTruck[]) {
  const button = document.createElement("button");
  const loads = trucks.map((truck) => truck.loadNumber).join(", ");

  button.type = "button";
  button.className = MAP_PIN_GROUP_CLASSES;
  button.setAttribute(PIN_ATTRIBUTE, "");
  button.setAttribute("aria-label", `${trucks.length} trucks: ${loads}`);

  button.append(
    String(trucks.length),
    // A long list of loads would cover the map: past three, the count says it.
    mapPinLabel(trucks.length <= 3 ? loads : `${trucks.length} trucks`)
  );

  return button;
}
