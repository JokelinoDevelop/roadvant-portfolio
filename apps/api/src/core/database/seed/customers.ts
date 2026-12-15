import type { DatabaseService } from "@/core/database/database.provider";
import {
  customerContacts,
  customerLocations,
  customers,
} from "@/core/database/schemas";
import { GeocodeStatus } from "@/core/geocoding/geocodable-address";
import { arrivalAreaValues } from "@/geofences/arrival-area.sql";

import type { SeedActors } from "./actors";
import { CUSTOMER_PROFILES, FACILITY_DETAILS } from "./customer-profiles";
import type {
  CustomerProfile,
  CustomerTenant as Tenant,
  ExtraLocation,
} from "./customer-profiles";
import {
  DROPOFF_INSTRUCTIONS,
  FACILITIES,
  facilityArrivalArea,
  laneOf,
  PICKUP_INSTRUCTIONS,
} from "./facilities";

type CustomerSeedTx = Pick<DatabaseService, "insert">;

export type SeedCustomers = {
  /** The customer that books loads on the lane starting at `facilityIndex`. */
  customerIdFor: (tenant: Tenant, facilityIndex: number) => string;
  /** The tenant's saved location for a fixture facility. */
  locationIdFor: (tenant: Tenant, facilityIndex: number) => string;
  /** The customer's own detention terms; null fields fall back to the organization's. */
  detentionTermsFor: (customerId: string) => {
    detentionFreeMinutes: number | null;
    detentionRateCents: number | null;
  };
  counts: { customers: number; contacts: number; locations: number };
};

function facilityLocations(profile: CustomerProfile) {
  return FACILITIES.flatMap((facility, index) =>
    profile.lanes.includes(laneOf(index))
      ? [
          {
            facilityIndex: index,
            name: facility.locationName,
            street: facility.street,
            city: facility.city,
            region: facility.region,
            postalCode: facility.postalCode,
            country: facility.country,
            timeZone: facility.timeZone,
            latitude: facility.latitude,
            longitude: facility.longitude,
            geocodeStatus: GeocodeStatus.Resolved,
            ...FACILITY_DETAILS[index],
            ...arrivalAreaValues(facilityArrivalArea(index)),
            defaultInstructions:
              index % 2 === 0 ? PICKUP_INSTRUCTIONS : DROPOFF_INSTRUCTIONS,
          },
        ]
      : []
  );
}

function extraLocationRow(location: ExtraLocation, now: Date) {
  const { archived, ...address } = location;

  return {
    ...address,
    country: "United States",
    archivedAt: archived ? now : null,
  };
}

export async function seedCustomers(
  tx: CustomerSeedTx,
  actors: SeedActors,
  now: Date
): Promise<SeedCustomers> {
  const inserted = await tx
    .insert(customers)
    .values(
      CUSTOMER_PROFILES.map(
        ({
          tenant,
          lanes: _lanes,
          archived,
          contacts: _contacts,
          extraLocations: _extra,
          ...profile
        }) => ({
          ...profile,
          organizationId: actors.organizations[tenant],
          createdBy: actors.broker.id,
          archivedAt: archived ? now : null,
        })
      )
    )
    .returning();

  const customerOf = (profile: CustomerProfile) => {
    const customer = inserted.find(
      (row) =>
        row.organizationId === actors.organizations[profile.tenant] &&
        row.name === profile.name
    );

    if (!customer) {
      throw new Error(`Could not find seeded customer ${profile.name}`);
    }

    return customer;
  };

  const contactRows = CUSTOMER_PROFILES.flatMap((profile) => {
    const customer = customerOf(profile);

    return profile.contacts.map(({ archived, ...contact }) => ({
      ...contact,
      organizationId: customer.organizationId,
      customerId: customer.id,
      archivedAt: archived ? now : null,
    }));
  });

  await tx.insert(customerContacts).values(contactRows);

  const plannedLocations = CUSTOMER_PROFILES.flatMap((profile) => {
    const customer = customerOf(profile);

    const owner = {
      organizationId: customer.organizationId,
      customerId: customer.id,
    };

    return [
      ...facilityLocations(profile).map(({ facilityIndex, ...location }) => ({
        facilityIndex,
        row: { ...owner, ...location },
      })),
      ...(profile.extraLocations ?? []).map((location) => ({
        facilityIndex: null,
        row: { ...owner, ...extraLocationRow(location, now) },
      })),
    ];
  });

  const insertedLocations = await tx
    .insert(customerLocations)
    .values(plannedLocations.map(({ row }) => row))
    .returning({ id: customerLocations.id });

  const locationIds = new Map<string, string>();

  for (const [index, planned] of plannedLocations.entries()) {
    const location = insertedLocations[index];

    if (planned.facilityIndex !== null && location) {
      locationIds.set(
        `${planned.row.organizationId}:${planned.facilityIndex}`,
        location.id
      );
    }
  }

  const laneOwner = (tenant: Tenant, facilityIndex: number) => {
    const profile = CUSTOMER_PROFILES.find(
      (candidate) =>
        candidate.tenant === tenant &&
        candidate.lanes.includes(laneOf(facilityIndex))
    );

    if (!profile) {
      throw new Error(
        `No seed customer books lane ${laneOf(facilityIndex)} for ${tenant}`
      );
    }

    return customerOf(profile);
  };

  return {
    customerIdFor: (tenant, facilityIndex) =>
      laneOwner(tenant, facilityIndex).id,
    locationIdFor: (tenant, facilityIndex) => {
      const id = locationIds.get(
        `${actors.organizations[tenant]}:${facilityIndex}`
      );

      if (id === undefined) {
        throw new Error(
          `No saved ${tenant} location for facility ${facilityIndex}`
        );
      }

      return id;
    },
    detentionTermsFor: (customerId) => {
      const customer = inserted.find((row) => row.id === customerId);

      return {
        detentionFreeMinutes: customer?.detentionFreeMinutes ?? null,
        detentionRateCents: customer?.detentionRateCents ?? null,
      };
    },
    counts: {
      customers: inserted.length,
      contacts: contactRows.length,
      locations: insertedLocations.length,
    },
  };
}
