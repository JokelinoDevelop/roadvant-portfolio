import { cliDatabase as db } from "@/core/database/cli-database";
import {
  deliveryActivityEvents,
  deliveries,
  deliveryStops,
  driverRequests,
  requestEmailDispatches,
  stopMilestoneHistory,
} from "@/core/database/schemas";
import type { SeedActors } from "@/core/database/seed/actors";
import { buildActivityRows } from "@/core/database/seed/builders/activity-events";
import { buildDeliveryRows } from "@/core/database/seed/builders/deliveries";
import { buildDispatchRows } from "@/core/database/seed/builders/dispatches";
import { buildMilestoneRows } from "@/core/database/seed/builders/milestones";
import {
  buildRequestRows,
  requestScenarios,
} from "@/core/database/seed/builders/requests";
import type { RequestScenario } from "@/core/database/seed/builders/requests";
import { buildStopRows } from "@/core/database/seed/builders/stops";
import { deliveryScenarios } from "@/core/database/seed/scenarios";
import type { SeedScenario } from "@/core/database/seed/scenarios";

import { seedAccessorials } from "./accessorials";
import { seedCarriers } from "./carriers";
import { seedCustomers } from "./customers";
import { seedDeliveryFeatures } from "./features";
import type { SeedFeatureSummary } from "./features";
import { seedFleetDrivers } from "./fleet-drivers";
import { seedRosterDrivers } from "./roster-drivers";
import type { SeedStoredObject } from "./seeded-graph";
import { seedTeams } from "./teams";

export type SeedDeliverySummary = {
  loadNumbers: { primary: string[]; secondary: string[] };
  storedObjects: SeedStoredObject[];
  rowCounts: SeedFeatureSummary["rowCounts"] & {
    fleetDrivers: number;
    customers: number;
    customerContacts: number;
    customerLocations: number;
    carriers: number;
    carrierDrivers: number;
    rosterDrivers: number;
    deliveries: number;
    stops: number;
    requests: number;
    dispatches: number;
    milestones: number;
    activityEvents: number;
    accessorials: number;
    teams: number;
  };
};

// Example: deliveryKey("org-1", "CRF-10481") is "org-1:CRF-10481".
function deliveryKey(organizationId: string, loadNumber: string) {
  return `${organizationId}:${loadNumber}`;
}

/** Inserts each table once and resolves generated IDs for the next builder. */
export function seedDeliveries(
  actors: SeedActors,
  now: Date
): Promise<SeedDeliverySummary> {
  const scenarios = deliveryScenarios(now);
  const requestsToSeed = requestScenarios(scenarios);

  return db.transaction(async (tx) => {
    const seededCustomers = await seedCustomers(tx, actors, now);
    const seededCarriers = await seedCarriers(tx, actors);
    const seededRosterDrivers = await seedRosterDrivers(tx, actors);
    const fleetDrivers = await seedFleetDrivers(tx);

    const insertedDeliveries = await tx
      .insert(deliveries)
      .values(
        buildDeliveryRows(
          scenarios,
          actors,
          seededCustomers,
          seededCarriers,
          seededRosterDrivers,
          now
        )
      )
      .returning();

    const deliveryByKey = new Map(
      insertedDeliveries.map((delivery) => [
        deliveryKey(delivery.organizationId, delivery.loadNumber),
        delivery,
      ])
    );

    // Example: a primary-tenant CRF-10481 scenario resolves by its tenant and load number.
    const deliveryFor = (scenario: SeedScenario) => {
      const delivery = deliveryByKey.get(
        deliveryKey(actors.organizations[scenario.tenant], scenario.loadNumber)
      );

      if (delivery === undefined) {
        throw new Error(
          `Could not find seeded delivery ${scenario.loadNumber}`
        );
      }

      return delivery;
    };

    // Example: deliveryIdFor(scenario) returns the generated ID for that scenario's delivery.
    const deliveryIdFor = (scenario: SeedScenario) => deliveryFor(scenario).id;

    const insertedStops = await tx
      .insert(deliveryStops)
      .values(
        buildStopRows(
          scenarios,
          deliveryIdFor,
          (scenario, facilityIndex) =>
            seededCustomers.locationIdFor(scenario.tenant, facilityIndex),
          now
        )
      )
      .returning();

    const stopById = new Map(insertedStops.map((stop) => [stop.id, stop]));

    // Example: stopFor(id) returns that inserted stop or throws if it was not returned.
    const stopFor = (stopId: string) => {
      const stop = stopById.get(stopId);

      if (stop === undefined) {
        throw new Error(`Could not find seeded stop ${stopId}`);
      }

      return stop;
    };

    const deliveryById = new Map(
      insertedDeliveries.map((delivery) => [delivery.id, delivery])
    );

    // Each request snapshots the load's carrier and terms, as sending does.
    const insertedRequests = await tx
      .insert(driverRequests)
      .values(
        buildRequestRows(
          requestsToSeed,
          deliveryIdFor,
          actors,
          fleetDrivers,
          now
        ).map((request) => {
          const delivery = deliveryById.get(request.deliveryId);

          return {
            ...request,
            carrierId: delivery?.carrierId ?? null,
            carrierDetentionFreeMinutes:
              delivery?.carrierDetentionFreeMinutes ?? null,
            carrierDetentionRateCents:
              delivery?.carrierDetentionRateCents ?? null,
          };
        })
      )
      .returning();

    const requestByConfig = new Map(
      insertedRequests.map((request) => [
        `${request.deliveryId}:${request.state}`,
        request,
      ])
    );

    // Resolve historical and current requests independently for reassigned loads.
    const requestFor = ({ scenario, config }: RequestScenario) => {
      const request = requestByConfig.get(
        `${deliveryIdFor(scenario)}:${config.state}`
      );

      if (request === undefined) {
        throw new Error(
          `Could not find seeded request for ${scenario.loadNumber}`
        );
      }

      return request;
    };

    const insertedDispatches = await tx
      .insert(requestEmailDispatches)
      .values(buildDispatchRows(requestsToSeed, requestFor, now))
      .returning();

    const dispatchByRequestId = new Map(
      insertedDispatches.map((dispatch) => [dispatch.requestId, dispatch])
    );

    // Example: dispatchFor(requestId) returns the email dispatch inserted for that request.
    const dispatchFor = (requestId: string) => {
      const dispatch = dispatchByRequestId.get(requestId);

      if (dispatch === undefined) {
        throw new Error(`Could not find seeded dispatch for ${requestId}`);
      }

      return dispatch;
    };

    const insertedMilestones = await tx
      .insert(stopMilestoneHistory)
      .values(buildMilestoneRows(insertedStops, actors.broker.id))
      .returning();

    await tx.insert(deliveryActivityEvents).values(
      buildActivityRows({
        scenarios: requestsToSeed,
        requestFor,
        dispatchFor,
        milestones: insertedMilestones,
        stopFor,
        actors,
      })
    );

    const graph = {
      actors,
      now,
      deliveries: insertedDeliveries,
      stops: insertedStops,
      requests: insertedRequests,
    };

    const accessorialCount = await seedAccessorials(tx, graph, seededCustomers);

    const seededTeams = await seedTeams(tx, actors, now);

    const features = await seedDeliveryFeatures(tx, graph);

    return {
      loadNumbers: {
        primary: scenarios
          .filter((scenario) => scenario.tenant === "primary")
          .map((scenario) => scenario.loadNumber),
        secondary: scenarios
          .filter((scenario) => scenario.tenant === "secondary")
          .map((scenario) => scenario.loadNumber),
      },
      storedObjects: features.storedObjects,
      rowCounts: {
        ...features.rowCounts,
        // Every timeline entry, including the ones the feature seeds wrote.
        activityEvents: await tx.$count(deliveryActivityEvents),
        accessorials: accessorialCount,
        teams: seededTeams.teams,
        fleetDrivers: fleetDrivers.count,
        customers: seededCustomers.counts.customers,
        customerContacts: seededCustomers.counts.contacts,
        customerLocations: seededCustomers.counts.locations,
        carriers: seededCarriers.carrierCount,
        carrierDrivers: seededCarriers.driverCount,
        rosterDrivers: seededRosterDrivers.count,
        deliveries: insertedDeliveries.length,
        dispatches: insertedDispatches.length,
        milestones: insertedMilestones.length,
        requests: insertedRequests.length,
        stops: insertedStops.length,
      },
    };
  });
}
