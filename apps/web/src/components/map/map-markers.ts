// Browser-only: rasterises the brand map markers for MapLibre.
import type { MapLibreMap } from "maplibre-gl";

import destinationDarkUrl from "@/assets/markers/marker-destination-dark.svg?url";
import destinationUrl from "@/assets/markers/marker-destination.svg?url";
import originDarkUrl from "@/assets/markers/marker-origin-dark.svg?url";
import originUrl from "@/assets/markers/marker-origin.svg?url";
import truckDarkUrl from "@/assets/markers/marker-truck-dark.svg?url";
import truckLiveDarkUrl from "@/assets/markers/marker-truck-live-dark.svg?url";
import truckLiveUrl from "@/assets/markers/marker-truck-live.svg?url";
import truckQuietDarkUrl from "@/assets/markers/marker-truck-quiet-dark.svg?url";
import truckQuietUrl from "@/assets/markers/marker-truck-quiet.svg?url";
import truckUrl from "@/assets/markers/marker-truck.svg?url";

import type { MapTheme } from "./map-theme";

/**
 * The brand markers (brand/markers). Each is drawn at 2x, so its on-screen
 * size is half its viewBox. `anchorOffsetY` moves the anchor from the bottom
 * edge to the destination pin's needle tip.
 */
const MARKERS = {
  destination: {
    anchorOffsetY: 2,
    height: 52,
    urls: { dark: destinationDarkUrl, light: destinationUrl },
    width: 40,
  },
  origin: {
    anchorOffsetY: 0,
    height: 32,
    urls: { dark: originDarkUrl, light: originUrl },
    width: 32,
  },
  truck: {
    anchorOffsetY: 0,
    height: 56,
    urls: { dark: truckDarkUrl, light: truckUrl },
    width: 56,
  },
  "truck-live": {
    anchorOffsetY: 0,
    height: 56,
    urls: { dark: truckLiveDarkUrl, light: truckLiveUrl },
    width: 56,
  },
  "truck-quiet": {
    anchorOffsetY: 0,
    height: 56,
    urls: { dark: truckQuietDarkUrl, light: truckQuietUrl },
    width: 56,
  },
} as const;

export type MapMarkerName = keyof typeof MARKERS;

const PIXEL_RATIO = 2;

/** The image id a symbol layer uses for a marker. */
export function markerImageId(name: MapMarkerName) {
  return `brand-${name}`;
}

/** How far the destination pin rises above its point, in CSS pixels. */
export const DESTINATION_PIN_HEIGHT_PX = MARKERS.destination.height;

/** Offset from the bottom anchor to the destination needle tip, in CSS pixels. */
export const DESTINATION_ANCHOR_OFFSET: [number, number] = [
  0,
  MARKERS.destination.anchorOffsetY,
];

/** An `<img>` for an HTML map marker, sized to the marker's on-screen size. */
export function markerElement(
  name: MapMarkerName,
  theme: MapTheme,
  label: string
) {
  const marker = MARKERS[name];
  const element = document.createElement("img");
  element.src = marker.urls[theme];
  element.alt = label;
  element.title = label;
  element.width = marker.width / PIXEL_RATIO;
  element.height = marker.height / PIXEL_RATIO;
  element.draggable = false;

  return element;
}

async function loadImage(url: string) {
  const image = new Image();
  image.src = url;
  await image.decode();

  return image;
}

async function rasterise(name: MapMarkerName, theme: MapTheme) {
  const { height, urls, width } = MARKERS[name];
  const image = await loadImage(urls[theme]);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");

  if (!context) {
    throw new Error("Canvas 2D is unavailable for map markers.");
  }

  context.drawImage(image, 0, 0, width, height);

  return context.getImageData(0, 0, width, height);
}

export type MarkerImages = (readonly [MapMarkerName, ImageData])[];

/** Rasterises markers once per map; register them on every style load. */
export function loadMarkerImages(
  theme: MapTheme,
  names: MapMarkerName[]
): Promise<MarkerImages> {
  return Promise.all(
    names.map(async (name) => [name, await rasterise(name, theme)] as const)
  );
}

/**
 * Adds marker images to the map's current style. Styles drop their images
 * when replaced, so call this from every `style.load`, before the layers.
 */
export function registerMarkerImages(map: MapLibreMap, images: MarkerImages) {
  for (const [name, image] of images) {
    if (!map.hasImage(markerImageId(name))) {
      map.addImage(markerImageId(name), image, { pixelRatio: PIXEL_RATIO });
    }
  }
}
