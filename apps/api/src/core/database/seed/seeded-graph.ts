import type { DatabaseService } from "@/core/database/database.provider";
import type {
  Delivery,
  DeliveryStop,
  DriverRequest,
} from "@/core/database/schemas";

import type { SeedActors } from "./actors";

export type SeedTx = Pick<DatabaseService, "insert" | "update" | "execute">;

/** An object the seed's rows point at, uploaded to storage after the transaction. */
export type SeedStoredObject = {
  key: string;
  content: "photo" | "document";
};

/** The rows the core seed inserted, which the feature seeds build on. */
export type SeededGraph = {
  actors: SeedActors;
  now: Date;
  deliveries: Delivery[];
  stops: DeliveryStop[];
  requests: DriverRequest[];
};

export type SeedTenant = keyof SeedActors["organizations"];

/** Lookups over the seeded rows; each throws when a fixture names a missing row. */
export function graphLookups(graph: SeededGraph) {
  const deliveryByLoad = (tenant: SeedTenant, loadNumber: string) => {
    const delivery = graph.deliveries.find(
      (candidate) =>
        candidate.organizationId === graph.actors.organizations[tenant] &&
        candidate.loadNumber === loadNumber
    );

    if (!delivery) {
      throw new Error(`Could not find seeded delivery ${loadNumber}`);
    }

    return delivery;
  };

  const stopsOf = (deliveryId: string) =>
    graph.stops
      .filter((stop) => stop.deliveryId === deliveryId)
      .toSorted((left, right) => left.position - right.position);

  /** The accepted request whose driver holds the load; a give-back no longer counts. */
  const assignmentOf = (deliveryId: string) =>
    graph.requests.find(
      (request) =>
        request.deliveryId === deliveryId &&
        request.state === "accepted" &&
        request.matchedUserId !== null &&
        request.acceptedAt !== null
    );

  const requireAssignment = (delivery: Delivery) => {
    const assignment = assignmentOf(delivery.id);

    if (!assignment?.matchedUserId || !assignment.acceptedAt) {
      throw new Error(`Seeded delivery ${delivery.loadNumber} has no driver`);
    }

    return {
      ...assignment,
      matchedUserId: assignment.matchedUserId,
      acceptedAt: assignment.acceptedAt,
    };
  };

  return { deliveryByLoad, stopsOf, assignmentOf, requireAssignment };
}

/** Example: offsetByMinutes(10:00, -15) is 09:45. */
export function offsetByMinutes(from: Date, minutes: number) {
  return new Date(from.getTime() + minutes * 60_000);
}
