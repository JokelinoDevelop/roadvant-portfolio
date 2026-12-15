import { describe, expect, it } from "vitest";

import { listSetupSteps } from "./setup-guide-steps";
import type { SetupProgress, SetupStepPermissions } from "./setup-guide-steps";

const everyStep: SetupStepPermissions = {
  carrier: true,
  customer: true,
  delivery: true,
  driverRequest: true,
  teammate: true,
};

const nothingDone: SetupProgress = {
  dismissedAt: null,
  hasCarrierOrDriver: false,
  hasCustomer: false,
  hasDelivery: false,
  hasDriverRequest: false,
  hasTeammate: false,
  latestDeliveryId: null,
};

describe(listSetupSteps, () => {
  it("leaves out the invitation step for a role that cannot invite", () => {
    const steps = listSetupSteps(nothingDone, {
      ...everyStep,
      teammate: false,
    });

    expect(steps.map(({ id }) => id)).toStrictEqual([
      "customer",
      "carrier",
      "delivery",
      "driverRequest",
    ]);
  });

  it("offers a dispatcher only the step it can act on", () => {
    const steps = listSetupSteps(nothingDone, {
      carrier: false,
      customer: false,
      delivery: false,
      driverRequest: true,
      teammate: false,
    });

    expect(steps.map(({ id }) => id)).toStrictEqual(["driverRequest"]);
  });

  it("marks only the steps whose records exist as done", () => {
    const steps = listSetupSteps(
      { ...nothingDone, hasCustomer: true, hasTeammate: true },
      everyStep
    );

    expect(steps.filter(({ done }) => done).map(({ id }) => id)).toStrictEqual([
      "customer",
      "teammate",
    ]);
  });
});
