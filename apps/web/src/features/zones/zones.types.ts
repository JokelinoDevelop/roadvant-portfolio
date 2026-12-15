import type { ZoneResponseDtoOutput } from "@roadvant/api-client";

export type Zone = ZoneResponseDtoOutput;

export type ZoneKind = Zone["kind"];

/** A truck inside the selected zone, where it last reported. */
export type ZoneTruck = {
  deliveryId: string;
  label: string;
  latitude: number;
  longitude: number;
};
