import { CUSTOMER_ACCESS_LEVELS } from "@roadvant/shared/teams";
import { sql } from "drizzle-orm";
import {
  check,
  foreignKey,
  index,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import type { TeamActivityDetails } from "@/teams/activity/team-activity.schema";

import { invitations, members, organizations, users } from "./auth.table";
import { customers } from "./customer.table";

export const customerAccess = pgEnum("customer_access", CUSTOMER_ACCESS_LEVELS);

/** A group of an organization's people who work a set of its customers. */
export const teams = pgTable(
  "teams",
  {
    id: uuid().defaultRandom().primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    name: text().notNull(),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    unique("teams_organization_id_unique").on(table.organizationId, table.id),
    uniqueIndex("teams_organization_name_uidx").on(
      table.organizationId,
      sql`lower(${table.name})`
    ),
    check("teams_name_nonblank_check", sql`length(btrim(${table.name})) > 0`),
    index("teams_created_by_idx").on(table.createdBy),
  ]
);

/**
 * Who is on a team. The key to the membership row means a member leaving the
 * organization leaves its teams, and a team cannot gain another tenant's user.
 */
export const teamMembers = pgTable(
  "team_members",
  {
    teamId: uuid("team_id").notNull(),
    organizationId: uuid("organization_id").notNull(),
    userId: uuid("user_id").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    primaryKey({
      name: "team_members_pk",
      columns: [table.teamId, table.userId],
    }),
    foreignKey({
      name: "team_members_organization_team_fk",
      columns: [table.organizationId, table.teamId],
      foreignColumns: [teams.organizationId, teams.id],
    }).onDelete("cascade"),
    foreignKey({
      name: "team_members_organization_member_fk",
      columns: [table.organizationId, table.userId],
      foreignColumns: [members.organizationId, members.userId],
    }).onDelete("cascade"),
    index("team_members_organization_user_idx").on(
      table.organizationId,
      table.userId
    ),
  ]
);

/** Which customers a team works. A customer may be on several teams. */
export const teamCustomers = pgTable(
  "team_customers",
  {
    teamId: uuid("team_id").notNull(),
    organizationId: uuid("organization_id").notNull(),
    customerId: uuid("customer_id").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    primaryKey({
      name: "team_customers_pk",
      columns: [table.teamId, table.customerId],
    }),
    foreignKey({
      name: "team_customers_organization_team_fk",
      columns: [table.organizationId, table.teamId],
      foreignColumns: [teams.organizationId, teams.id],
    }).onDelete("cascade"),
    foreignKey({
      name: "team_customers_organization_customer_fk",
      columns: [table.organizationId, table.customerId],
      foreignColumns: [customers.organizationId, customers.id],
    }).onDelete("cascade"),
    index("team_customers_organization_customer_idx").on(
      table.organizationId,
      table.customerId
    ),
  ]
);

/**
 * A member's customer access. No row means `teams`, so a member added without
 * one sees nothing until placed. Owners and managers see every customer
 * whatever is stored here.
 */
export const memberCustomerAccess = pgTable(
  "member_customer_access",
  {
    organizationId: uuid("organization_id").notNull(),
    userId: uuid("user_id").notNull(),
    access: customerAccess().notNull(),
    updatedBy: uuid("updated_by").references(() => users.id),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    primaryKey({
      name: "member_customer_access_pk",
      columns: [table.organizationId, table.userId],
    }),
    foreignKey({
      name: "member_customer_access_organization_member_fk",
      columns: [table.organizationId, table.userId],
      foreignColumns: [members.organizationId, members.userId],
    }).onDelete("cascade"),
    index("member_customer_access_updated_by_idx").on(table.updatedBy),
  ]
);

/** Append-only log of team and access changes, read by owners and managers. */
export const teamActivityEvents = pgTable(
  "team_activity_events",
  {
    id: uuid().defaultRandom().primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    occurredAt: timestamp("occurred_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    actorId: uuid("actor_id").references(() => users.id),
    details: jsonb().$type<TeamActivityDetails>().notNull(),
  },
  (table) => [
    index("team_activity_organization_time_idx").on(
      table.organizationId,
      table.occurredAt.desc(),
      table.id.desc()
    ),
    index("team_activity_actor_idx").on(table.actorId),
  ]
);

/** The customer access an invitation grants when it is accepted. */
export const invitationCustomerAccess = pgTable("invitation_customer_access", {
  invitationId: uuid("invitation_id")
    .primaryKey()
    .references(() => invitations.id, { onDelete: "cascade" }),
  access: customerAccess().notNull(),
});

/** Teams an invitation adds the person to when it is accepted. */
export const invitationTeams = pgTable(
  "invitation_teams",
  {
    invitationId: uuid("invitation_id")
      .notNull()
      .references(() => invitations.id, { onDelete: "cascade" }),
    teamId: uuid("team_id").notNull(),
    organizationId: uuid("organization_id").notNull(),
  },
  (table) => [
    primaryKey({
      name: "invitation_teams_pk",
      columns: [table.invitationId, table.teamId],
    }),
    foreignKey({
      name: "invitation_teams_organization_team_fk",
      columns: [table.organizationId, table.teamId],
      foreignColumns: [teams.organizationId, teams.id],
    }).onDelete("cascade"),
    index("invitation_teams_organization_team_idx").on(
      table.organizationId,
      table.teamId
    ),
  ]
);

export type Team = typeof teams.$inferSelect;

export type TeamActivityEvent = typeof teamActivityEvents.$inferSelect;

export type TeamActivityEventInsert = typeof teamActivityEvents.$inferInsert;
