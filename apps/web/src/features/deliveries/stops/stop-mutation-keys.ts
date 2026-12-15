import { deliveriesKeys } from "../deliveries.queries";

export const stopMutationKeys = {
  all: (organizationId: string, id: string) => [
    ...deliveriesKeys.detail(organizationId, id),
    "stops",
  ],
  create: (organizationId: string, id: string) => [
    ...stopMutationKeys.all(organizationId, id),
    "create",
  ],
  update: (organizationId: string, id: string) => [
    ...stopMutationKeys.all(organizationId, id),
    "update",
  ],
  move: (organizationId: string, id: string) => [
    ...stopMutationKeys.all(organizationId, id),
    "move",
  ],
  remove: (organizationId: string, id: string) => [
    ...stopMutationKeys.all(organizationId, id),
    "remove",
  ],
  milestone: (organizationId: string, id: string) => [
    ...stopMutationKeys.all(organizationId, id),
    "milestone",
  ],
};
