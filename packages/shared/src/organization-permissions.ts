import { createAccessControl } from "better-auth/plugins/access";
import {
  adminAc as organizationAdminAc,
  defaultStatements,
  memberAc,
  ownerAc,
} from "better-auth/plugins/organization/access";

/**
 * The jobs at a freight brokerage. Sales (`broker`) owns customers, rates and
 * cancellations; operations (`dispatcher`) works booked loads without seeing
 * money; `accounting` settles; `owner` and `manager` run people and settings.
 */
export const ORGANIZATION_ROLES = [
  "owner",
  "manager",
  "broker",
  "dispatcher",
  "accounting",
] as const;

export type OrganizationRole = (typeof ORGANIZATION_ROLES)[number];

/**
 * The roles an invitation may carry. An organization has exactly one owner, so
 * ownership moves only by transfer: an owner invitation could never be accepted.
 */
export const INVITATION_ROLES = [
  "manager",
  "broker",
  "dispatcher",
  "accounting",
] as const satisfies readonly OrganizationRole[];

export type InvitationRole = (typeof INVITATION_ROLES)[number];

/** How long an invitation can be accepted; the API sets Better Auth to it. */
export const INVITATION_EXPIRES_IN_HOURS = 48;

export const organizationStatement = {
  ...defaultStatements,
  delivery: ["read", "create", "update", "assign", "cancel"],
  /** Customer rate, carrier pay and the margin between them. */
  rate: ["read", "update"],
  /** `decide`: approve, waive or adjust. `settle`: bill and mark paid. */
  accessorial: ["decide", "settle"],
  document: ["manage"],
  customer: ["read", "manage"],
  carrier: ["read", "create", "update", "archive"],
  rosterDriver: ["read", "create", "update", "archive"],
  invitation: [...defaultStatements.invitation, "list"],
  member: [...defaultStatements.member, "read"],
  /** `update` covers members, customer assignment and member customer access. */
  team: [...defaultStatements.team, "read"],
} as const;

export const organizationAc = createAccessControl(organizationStatement);

/** Everything about loads, money and the address books: owners and managers. */
const fullOperations = {
  delivery: ["read", "create", "update", "assign", "cancel"],
  rate: ["read", "update"],
  accessorial: ["decide", "settle"],
  document: ["manage"],
  customer: ["read", "manage"],
  carrier: ["read", "create", "update", "archive"],
  rosterDriver: ["read", "create", "update", "archive"],
} as const;

export const organizationRoles = {
  owner: organizationAc.newRole({
    ...ownerAc.statements,
    ...fullOperations,
    invitation: [...ownerAc.statements.invitation, "list"],
    member: [...ownerAc.statements.member, "read"],
    team: [...ownerAc.statements.team, "read"],
  }),
  manager: organizationAc.newRole({
    ...organizationAdminAc.statements,
    ...fullOperations,
    invitation: [...organizationAdminAc.statements.invitation, "list"],
    member: [...organizationAdminAc.statements.member, "read"],
    team: [...organizationAdminAc.statements.team, "read"],
  }),
  broker: organizationAc.newRole({
    ...memberAc.statements,
    delivery: ["read", "create", "update", "assign", "cancel"],
    rate: ["read", "update"],
    accessorial: ["decide"],
    document: ["manage"],
    customer: ["read", "manage"],
    carrier: ["read", "create", "update", "archive"],
    rosterDriver: ["read", "create", "update", "archive"],
    member: ["read"],
    team: ["read"],
  }),
  dispatcher: organizationAc.newRole({
    ...memberAc.statements,
    delivery: ["read", "update", "assign"],
    document: ["manage"],
    customer: ["read"],
    carrier: ["read", "update"],
    rosterDriver: ["read", "update"],
    member: ["read"],
    team: ["read"],
  }),
  accounting: organizationAc.newRole({
    ...memberAc.statements,
    delivery: ["read"],
    rate: ["read"],
    accessorial: ["settle"],
    document: ["manage"],
    customer: ["read"],
    carrier: ["read"],
    rosterDriver: ["read"],
    member: ["read"],
    team: ["read"],
  }),
};

/** How each role is named and explained wherever a person picks one. */
export const organizationRoleDetails: Record<
  OrganizationRole,
  { label: string; description: string }
> = {
  owner: {
    label: "Owner",
    description:
      "Everything, including deleting or exporting the organization.",
  },
  manager: {
    label: "Manager",
    description: "Runs the team and settings, every load and settlement.",
  },
  broker: {
    label: "Broker",
    description: "Customers, rates, booking, assigning and cancelling loads.",
  },
  dispatcher: {
    label: "Dispatcher",
    description: "Works booked loads and drivers. Does not see rates.",
  },
  accounting: {
    label: "Accounting",
    description: "Rates, documents, billing and carrier payment.",
  },
};
