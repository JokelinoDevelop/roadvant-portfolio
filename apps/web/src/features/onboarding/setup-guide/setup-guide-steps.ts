import type { SetupProgressResponseDtoOutput } from "@roadvant/api-client";

export type SetupProgress = SetupProgressResponseDtoOutput;

export type SetupStepId =
  | "customer"
  | "carrier"
  | "delivery"
  | "driverRequest"
  | "teammate";

export type SetupStep = {
  id: SetupStepId;
  title: string;
  /** One line on why the step matters. */
  reason: string;
  done: boolean;
};

/** Whether the role can act on each step; a step it cannot act on is left out. */
export type SetupStepPermissions = Record<SetupStepId, boolean>;

/** The setup steps this role can act on, in the order they are worked. */
export function listSetupSteps(
  progress: SetupProgress,
  permissions: SetupStepPermissions
): SetupStep[] {
  const steps: SetupStep[] = [
    {
      done: progress.hasCustomer,
      id: "customer",
      reason: "Every delivery is moved for a customer.",
      title: "Add a customer",
    },
    {
      done: progress.hasCarrierOrDriver,
      id: "carrier",
      reason: "Save the carriers you hire or the drivers who run your trucks.",
      title: "Add a carrier or driver",
    },
    {
      done: progress.hasDelivery,
      id: "delivery",
      reason: "Plan the load, its stops and who moves it.",
      title: "Create your first delivery",
    },
    {
      done: progress.hasDriverRequest,
      id: "driverRequest",
      reason: progress.hasDelivery
        ? "Tracking starts once a driver accepts."
        : "Create a load first.",
      title: "Send a driver request",
    },
    {
      done: progress.hasTeammate,
      id: "teammate",
      reason: "Dispatch together from one list.",
      title: "Invite a teammate",
    },
  ];

  return steps.filter((step) => permissions[step.id]);
}
