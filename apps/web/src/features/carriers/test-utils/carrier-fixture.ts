import type {
  CarrierDriverResponseDtoOutput,
  CarrierResponseDtoOutput,
} from "@roadvant/api-client";

export const carrierFixture: CarrierResponseDtoOutput = {
  id: "33333333-3333-4333-8333-333333333333",
  organizationId: "organization-1",
  name: "Swift Haulers",
  mcNumber: "123456",
  dotNumber: "7654321",
  status: "active",
  archivedAt: null,
  contactName: "Dana Dispatch",
  contactEmail: "dana@swift.test",
  contactPhone: "555-0100",
  dispatchEmail: "dispatch@swift.test",
  notes: null,
  detentionFreeMinutes: null,
  detentionRateCents: null,
  createdBy: "actor",
  createdAt: "2026-10-07T10:00:00.000Z",
  updatedAt: "2026-10-07T10:00:00.000Z",
};

export const carrierDriverFixture: CarrierDriverResponseDtoOutput = {
  id: "44444444-4444-4444-8444-444444444444",
  carrierId: carrierFixture.id,
  name: "Sam Saved",
  email: "sam@swift.test",
  phone: null,
  archivedAt: null,
  createdAt: "2026-10-07T10:00:00.000Z",
  updatedAt: "2026-10-07T10:00:00.000Z",
};
