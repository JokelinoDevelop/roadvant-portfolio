import { LngLatBounds, Marker } from "maplibre-gl";
import type { MapLibreMap, PaddingOptions } from "maplibre-gl";

import { emphasiseMapPin } from "./map-pins";
import { groupPins } from "./pin-groups";

const GROUP_LIST_ZOOM = 11.5;
// Roughly 200 metres. Show a list for vehicles sharing the same yard.
const SAME_PLACE_DEGREES = 0.002;

export type MapPin = { ids: readonly string[]; marker: Marker };

type PinOptions<T> = {
  id: (item: T) => string;
  position: (item: T) => [number, number];
  renderSingle: (item: T) => HTMLElement;
  renderGroup: (members: readonly T[]) => HTMLElement;
  padding: number | PaddingOptions;
  onHighlight: (id: string | null) => void;
  onSelect: (id: string) => void;
  onSelectGroup: (ids: string[]) => void;
  onZoom: () => void;
};

function isOnePlace(bounds: LngLatBounds) {
  return (
    bounds.getEast() - bounds.getWest() < SAME_PLACE_DEGREES &&
    bounds.getNorth() - bounds.getSouth() < SAME_PLACE_DEGREES
  );
}

function listen(
  element: HTMLElement,
  id: string | null,
  highlight: (id: string | null) => void,
  select: () => void
) {
  for (const type of ["mouseenter", "focus"]) {
    element.addEventListener(type, () => highlight(id));
  }
  for (const type of ["mouseleave", "blur"]) {
    element.addEventListener(type, () => highlight(null));
  }
  element.addEventListener("click", (event) => {
    event.stopPropagation();
    select();
  });
}

/** Project again on each zoom because groups depend on screen distance. */
export function drawMapPins<T>(
  map: MapLibreMap,
  items: readonly T[],
  options: PinOptions<T>
): MapPin[] {
  const byId = new Map(items.map((item) => [options.id(item), item]));
  const groups = groupPins(
    items.map((item) => ({
      id: options.id(item),
      ...map.project(options.position(item)),
    }))
  );

  return groups.map((ids) => {
    const members = ids.flatMap((id) => byId.get(id) ?? []);
    const [only] = members;
    if (members.length === 1 && only) {
      const element = options.renderSingle(only);
      const id = options.id(only);
      listen(element, id, options.onHighlight, () => options.onSelect(id));
      return {
        ids,
        marker: new Marker({ element })
          .setLngLat(options.position(only))
          .addTo(map),
      };
    }

    const element = options.renderGroup(members);
    const bounds = new LngLatBounds();
    for (const item of members) {
      bounds.extend(options.position(item));
    }
    listen(element, null, options.onHighlight, () => {
      if (isOnePlace(bounds) || map.getZoom() >= GROUP_LIST_ZOOM) {
        options.onSelectGroup(ids);
      } else {
        options.onZoom();
        map.fitBounds(bounds, { maxZoom: 12, padding: options.padding });
      }
    });
    return {
      ids,
      marker: new Marker({ element }).setLngLat(bounds.getCenter()).addTo(map),
    };
  });
}

export function removeMapPins(pins: readonly MapPin[]) {
  for (const { marker } of pins) {
    marker.remove();
  }
}

export function emphasise(
  pins: readonly MapPin[],
  highlightedId: string | null,
  selectedId: string | null
) {
  for (const { ids, marker } of pins) {
    const selected = selectedId !== null && ids.includes(selectedId);
    emphasiseMapPin(marker.getElement(), {
      emphasised:
        selected || (highlightedId !== null && ids.includes(highlightedId)),
      selected,
    });
  }
}
