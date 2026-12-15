// Browser-only: called from map effects, never on the server.
import { setWorkerUrl } from "maplibre-gl";
import workerSource from "maplibre-gl/dist/maplibre-gl-worker.mjs?raw";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";

let devWorkerUrl: string | null = null;

/**
 * Points MapLibre at its worker. The build ships the worker as its own
 * asset. The dev server cannot serve it as is: its import analysis adds an
 * import of the HMR client to any module with a dynamic import, which then
 * runs inside the worker and throws "document is not defined" on every hot
 * update. In dev the worker therefore runs from a Blob of its untouched
 * source.
 */
export function configureMapWorker() {
  if (import.meta.env.DEV) {
    devWorkerUrl ??= URL.createObjectURL(
      new Blob([workerSource], { type: "text/javascript" })
    );

    setWorkerUrl(devWorkerUrl);

    return;
  }

  setWorkerUrl(workerUrl);
}
