import type {
  CustomerListResponseDtoOutput,
  CustomerResponseDtoOutput,
} from "@roadvant/api-client";

export const customerFixture: CustomerResponseDtoOutput = {
  id: "11111111-1111-4111-8111-111111111111",
  organizationId: "organization-1",
  name: "Acme Logistics",

  email: "jobs@acme.test",
  phone: "555",
  notes: "Call ahead",
  detentionFreeMinutes: null,
  detentionRateCents: null,
  billingAddress: null,
  paymentTermsDays: null,
  creditLimitCents: null,
  creditLimitCurrency: null,
  archivedAt: null,
  createdBy: "actor",
  createdAt: "2026-10-07T10:00:00.000Z",
  updatedAt: "2026-10-07T10:00:00.000Z",
  teams: [],
};

/** The customer as a directory row: one with no loads yet. */
export function asListItem(
  customer: CustomerResponseDtoOutput
): CustomerListResponseDtoOutput["data"][number] {
  return {
    ...customer,
    loadCount: 0,
    openLoads: 0,
    onTimePercent: null,
    lastLoadAt: null,
  };
}

export function sdkResult<T>(data: T) {
  return {
    data,
    request: new Request("http://localhost"),
    response: new Response(),
  };
}
