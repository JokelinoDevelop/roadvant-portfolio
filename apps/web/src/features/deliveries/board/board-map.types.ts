export type BoardTruck = {
  deliveryId: string;
  loadNumber: string;
  longitude: number;
  latitude: number;
  /** Seen within the quiet threshold; otherwise drawn as quiet. */
  live: boolean;
  /** Minutes stopped away from its stops (20 or more); null otherwise. */
  stoppedMinutes: number | null;
};

/** A planned stop of a load in view, drawn when no truck reports a position. */
export type BoardStop = {
  stopId: string;
  deliveryId: string;
  type: "pickup" | "dropoff";
  longitude: number;
  latitude: number;
};
