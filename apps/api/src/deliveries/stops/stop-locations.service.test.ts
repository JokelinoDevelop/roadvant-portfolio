import { beforeEach, describe, expect, it } from "vitest";
import { mock } from "vitest-mock-extended";
import type { MockProxy } from "vitest-mock-extended";

import { CustomerLocationsService } from "@/customers/locations/customer-locations.service";

import { StopLocationsService } from "./stop-locations.service";

const scope = {
  organizationId: "11111111-1111-4111-8111-111111111111",
  customerId: "22222222-2222-4222-8222-222222222222",
};

const KEPT = "33333333-3333-4333-8333-333333333333";
const PICKED = "44444444-4444-4444-8444-444444444444";
const STOP = "55555555-5555-4555-8555-555555555555";

describe(StopLocationsService, () => {
  let customerLocations: MockProxy<CustomerLocationsService>;
  let service: StopLocationsService;

  beforeEach(() => {
    customerLocations = mock<CustomerLocationsService>();
    customerLocations.lockForStops.mockResolvedValue(new Map());
    service = new StopLocationsService(customerLocations);
  });

  it("checks new stops' and changed references but not ones a stop keeps", async () => {
    await service.lockForPlan(
      scope,
      [
        { id: STOP, customerLocationId: KEPT },
        { customerLocationId: PICKED },
        { customerLocationId: null },
      ],
      [{ id: STOP, customerLocationId: KEPT }]
    );

    expect(customerLocations.lockForStops).toHaveBeenCalledWith(
      scope,
      [KEPT, PICKED],
      new Set([PICKED])
    );
  });

  it("treats a retained stop switching locations as a new pick", async () => {
    await service.lockForPlan(
      scope,
      [{ id: STOP, customerLocationId: PICKED }],
      [{ id: STOP, customerLocationId: KEPT }]
    );

    expect(customerLocations.lockForStops).toHaveBeenCalledWith(
      scope,
      [PICKED],
      new Set([PICKED])
    );
  });
});
