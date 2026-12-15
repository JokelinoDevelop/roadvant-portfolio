import { offsetByHours } from "@/common/utils/date";
import { DriverRequestInsert } from "@/core/database/schemas";
import type { SeedActors } from "@/core/database/seed/actors";
import type { SeedFleetDrivers } from "@/core/database/seed/fleet-drivers";
import type {
  SeedRecipient,
  SeedRequest,
  SeedScenario,
} from "@/core/database/seed/scenarios";

export type RequestScenario = {
  scenario: SeedScenario;
  config: SeedRequest;
};

export function requestScenarios(scenarios: SeedScenario[]): RequestScenario[] {
  return scenarios.flatMap((scenario) =>
    [scenario.previousRequest, scenario.request].flatMap((config) =>
      config ? [{ scenario, config }] : []
    )
  );
}

function transitionColumns(
  config: SeedRequest,
  actorId: string | undefined,
  brokerId: string,
  now: Date
): Partial<DriverRequestInsert> {
  switch (config.state) {
    case "accepted": {
      return {
        acceptedAt: offsetByHours(now, config.acceptedHours),
        acceptedBy: actorId,
        matchedUserId: actorId,
        transitionedBy: actorId,
        updatedAt: offsetByHours(now, config.acceptedHours),
      };
    }

    case "declined": {
      return {
        declinedAt: offsetByHours(now, config.declinedHours),
        declinedBy: actorId,
        transitionedBy: actorId,
        updatedAt: offsetByHours(now, config.declinedHours),
      };
    }

    case "cancelled": {
      return {
        acceptedAt: offsetByHours(now, config.acceptedHours),
        acceptedBy: actorId,
        matchedUserId: actorId,
        cancelledAt: offsetByHours(now, config.cancelledHours),
        cancelledBy: actorId,
        transitionedBy: actorId,
        updatedAt: offsetByHours(now, config.cancelledHours),
      };
    }

    case "revoked": {
      return {
        revokedAt: offsetByHours(now, config.revokedHours),
        revokedBy: brokerId,
        transitionedBy: brokerId,
        updatedAt: offsetByHours(now, config.revokedHours),
      };
    }

    default: {
      return {};
    }
  }
}

/** The account a request went to; the external recipient has none. */
function recipientOf(
  recipient: SeedRecipient,
  actors: SeedActors,
  fleet: Pick<SeedFleetDrivers, "userFor">
) {
  if (recipient.email === "fleet") {
    return fleet.userFor(recipient.fleetDriver);
  }

  if (recipient.email === "other") {
    return { id: undefined, email: "noah.williams@redwoodtransport.test" };
  }

  return actors[recipient.email];
}

export function buildRequestRows(
  scenarios: RequestScenario[],
  deliveryIdFor: (scenario: SeedScenario) => string,
  actors: SeedActors,
  fleet: Pick<SeedFleetDrivers, "userFor">,
  now: Date
): DriverRequestInsert[] {
  return scenarios.map(({ scenario, config }) => {
    const actor = recipientOf(config, actors, fleet);

    return {
      deliveryId: deliveryIdFor(scenario),
      email: actor.email,
      senderId: actors.broker.id,
      state: config.state,
      createdAt: offsetByHours(now, config.createdHours),
      sentAt: offsetByHours(now, config.sentHours),
      expiresAt:
        config.expiresHours === undefined
          ? undefined
          : offsetByHours(now, config.expiresHours),
      seenAt:
        config.seenHours === undefined
          ? undefined
          : offsetByHours(now, config.seenHours),
      updatedAt: offsetByHours(now, config.sentHours),
      ...transitionColumns(config, actor.id, actors.broker.id, now),
    };
  });
}
