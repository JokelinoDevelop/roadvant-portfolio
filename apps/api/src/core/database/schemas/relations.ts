import { defineRelations } from "drizzle-orm/relations";

import * as schema from "./index";

export const relations = defineRelations(schema, (r) => ({
  users: {
    sessions: r.many.sessions(),
    accounts: r.many.accounts(),
    members: r.many.members(),
    sentInvitations: r.many.invitations(),
    createdDeliveries: r.many.deliveries(),
    createdCustomers: r.many.customers(),
    createdCarriers: r.many.carriers(),
    deliveryActivityEvents: r.many.deliveryActivityEvents(),
    trackingSessions: r.many.deliveryTrackingSessions(),
    trackingCommands: r.many.deliveryTrackingCommands(),
  },
  customers: {
    deliveries: r.many.deliveries(),
    locations: r.many.customerLocations(),
    contacts: r.many.customerContacts(),
    organization: r.one.organizations({
      from: r.customers.organizationId,
      to: r.organizations.id,
    }),
    creator: r.one.users({ from: r.customers.createdBy, to: r.users.id }),
  },
  carriers: {
    deliveries: r.many.deliveries(),
    drivers: r.many.carrierDrivers(),
    organization: r.one.organizations({
      from: r.carriers.organizationId,
      to: r.organizations.id,
    }),
    creator: r.one.users({ from: r.carriers.createdBy, to: r.users.id }),
  },
  carrierDrivers: {
    carrier: r.one.carriers({
      from: [r.carrierDrivers.organizationId, r.carrierDrivers.carrierId],
      to: [r.carriers.organizationId, r.carriers.id],
    }),
  },
  customerLocations: {
    customer: r.one.customers({
      from: [
        r.customerLocations.organizationId,
        r.customerLocations.customerId,
      ],
      to: [r.customers.organizationId, r.customers.id],
    }),
  },
  customerContacts: {
    customer: r.one.customers({
      from: [r.customerContacts.organizationId, r.customerContacts.customerId],
      to: [r.customers.organizationId, r.customers.id],
    }),
  },
  sessions: {
    user: r.one.users({
      from: r.sessions.userId,
      to: r.users.id,
    }),
  },
  accounts: {
    user: r.one.users({
      from: r.accounts.userId,
      to: r.users.id,
    }),
  },
  organizations: {
    members: r.many.members(),
    invitations: r.many.invitations(),
    deliveries: r.many.deliveries(),
    customers: r.many.customers(),
    carriers: r.many.carriers(),
  },
  members: {
    organization: r.one.organizations({
      from: r.members.organizationId,
      to: r.organizations.id,
    }),
    user: r.one.users({
      from: r.members.userId,
      to: r.users.id,
    }),
  },
  invitations: {
    organization: r.one.organizations({
      from: r.invitations.organizationId,
      to: r.organizations.id,
    }),
    inviter: r.one.users({
      from: r.invitations.inviterId,
      to: r.users.id,
    }),
  },
  deliveries: {
    customer: r.one.customers({
      from: [r.deliveries.organizationId, r.deliveries.customerId],
      to: [r.customers.organizationId, r.customers.id],
    }),
    carrier: r.one.carriers({
      from: [r.deliveries.organizationId, r.deliveries.carrierId],
      to: [r.carriers.organizationId, r.carriers.id],
    }),
    organization: r.one.organizations({
      from: r.deliveries.organizationId,
      to: r.organizations.id,
    }),
    creator: r.one.users({ from: r.deliveries.createdBy, to: r.users.id }),
    stops: r.many.deliveryStops(),
    requests: r.many.driverRequests(),
    activityEvents: r.many.deliveryActivityEvents(),
    trackingSessions: r.many.deliveryTrackingSessions(),
  },
  deliveryStops: {
    delivery: r.one.deliveries({
      from: r.deliveryStops.deliveryId,
      to: r.deliveries.id,
    }),
    milestoneHistory: r.many.stopMilestoneHistory(),
  },
  driverRequests: {
    delivery: r.one.deliveries({
      from: r.driverRequests.deliveryId,
      to: r.deliveries.id,
    }),
    dispatches: r.many.requestEmailDispatches(),
    trackingSessions: r.many.deliveryTrackingSessions(),
  },
  deliveryTrackingSessions: {
    delivery: r.one.deliveries({
      from: [
        r.deliveryTrackingSessions.organizationId,
        r.deliveryTrackingSessions.deliveryId,
      ],
      to: [r.deliveries.organizationId, r.deliveries.id],
    }),
    request: r.one.driverRequests({
      from: [
        r.deliveryTrackingSessions.requestId,
        r.deliveryTrackingSessions.deliveryId,
        r.deliveryTrackingSessions.driverId,
      ],
      to: [
        r.driverRequests.id,
        r.driverRequests.deliveryId,
        r.driverRequests.matchedUserId,
      ],
    }),
    driver: r.one.users({
      from: r.deliveryTrackingSessions.driverId,
      to: r.users.id,
    }),
    points: r.many.deliveryTrackingPoints(),
  },
  deliveryTrackingPoints: {
    session: r.one.deliveryTrackingSessions({
      from: r.deliveryTrackingPoints.sessionId,
      to: r.deliveryTrackingSessions.id,
    }),
  },
  deliveryTrackingCommands: {
    actor: r.one.users({
      from: r.deliveryTrackingCommands.actorId,
      to: r.users.id,
    }),
  },
  requestEmailDispatches: {
    request: r.one.driverRequests({
      from: r.requestEmailDispatches.requestId,
      to: r.driverRequests.id,
    }),
  },
  stopMilestoneHistory: {
    stop: r.one.deliveryStops({
      from: r.stopMilestoneHistory.stopId,
      to: r.deliveryStops.id,
    }),
  },
  deliveryActivityEvents: {
    delivery: r.one.deliveries({
      from: r.deliveryActivityEvents.deliveryId,
      to: r.deliveries.id,
    }),
    actor: r.one.users({
      from: r.deliveryActivityEvents.actorId,
      to: r.users.id,
    }),
  },
}));
