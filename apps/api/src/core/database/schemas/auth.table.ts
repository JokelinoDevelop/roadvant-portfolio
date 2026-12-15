import { sql } from "drizzle-orm";
import {
  pgTable,
  text,
  timestamp,
  boolean,
  uuid,
  index,
  pgEnum,
  uniqueIndex,
} from "drizzle-orm/pg-core";

import { ORGANIZATION_ROLES } from "@/auth/organization.permissions";

import { GLOBAL_ROLES } from "../../../auth/global.permissions";

export const userRole = pgEnum("user_role", GLOBAL_ROLES);

export const organizationRole = pgEnum("organization_role", ORGANIZATION_ROLES);

export const users = pgTable("users", {
  id: uuid("id")
    .default(sql`pg_catalog.gen_random_uuid()`)
    .primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").default(false).notNull(),
  image: text("image"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at")
    .defaultNow()
    .$onUpdate(() => /* @__PURE__ */ new Date())
    .notNull(),
  role: userRole().default("user").notNull(),
  banned: boolean("banned").default(false),
  banReason: text("ban_reason"),
  banExpires: timestamp("ban_expires"),
  /** E.164; set only through Better Auth's phone verification. */
  phoneNumber: text("phone_number").unique(),
  phoneNumberVerified: boolean("phone_number_verified")
    .default(false)
    .notNull(),
  /** When the user asked to delete their account; sign-in is already gone. */
  deletionRequestedAt: timestamp("deletion_requested_at"),
  /**
   * When the deletion job erased the account's personal data. The row stays,
   * holding only the name, so the organizations' business records still say
   * who did what (`users/account-deletion/README.md`).
   */
  deletedAt: timestamp("deleted_at"),
  /**
   * When the user last signed in or their session was last refreshed (about
   * daily while in use). Impersonated sessions leave it alone.
   */
  lastActiveAt: timestamp("last_active_at"),
});

export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id")
      .default(sql`pg_catalog.gen_random_uuid()`)
      .primaryKey(),
    expiresAt: timestamp("expires_at").notNull(),
    token: text("token").notNull().unique(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    activeOrganizationId: text("active_organization_id"),
    impersonatedBy: text("impersonated_by"),
  },
  (table) => [index("sessions_userId_idx").on(table.userId)]
);

export const accounts = pgTable(
  "accounts",
  {
    id: uuid("id")
      .default(sql`pg_catalog.gen_random_uuid()`)
      .primaryKey(),
    // Keep historical issuer values. Better Auth now identifies accounts by provider.
    issuer: text("issuer"),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at"),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at"),
    scope: text("scope"),
    password: text("password"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    uniqueIndex("accounts_providerId_accountId_uidx").on(
      table.providerId,
      table.accountId
    ),
    index("accounts_userId_idx").on(table.userId),
  ]
);

export const verifications = pgTable(
  "verifications",
  {
    id: uuid("id")
      .default(sql`pg_catalog.gen_random_uuid()`)
      .primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [index("verifications_identifier_idx").on(table.identifier)]
);

export const organizations = pgTable("organizations", {
  id: uuid("id")
    .default(sql`pg_catalog.gen_random_uuid()`)
    .primaryKey(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  logo: text("logo"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  metadata: text("metadata"),
  timeZone: text("time_zone").default("America/Chicago").notNull(),
  /** Record arrivals and departures from geofence visits (`deliveries/geofencing`). */
  autoStopProgressEnabled: boolean("auto_stop_progress_enabled")
    .default(true)
    .notNull(),
  /** Email shipper tracking-link recipients when the truck is about 30 minutes out. */
  approachEmailsEnabled: boolean("approach_emails_enabled")
    .default(false)
    .notNull(),
  /** Email a customer's contacts when a load is running late for their stop. */
  delayEmailsEnabled: boolean("delay_emails_enabled").default(false).notNull(),
  /** Who a customer calls or writes about a shipment; shown on tracking pages. */
  contactPhone: text("contact_phone"),
  contactEmail: text("contact_email"),
  setupGuideDismissedAt: timestamp("setup_guide_dismissed_at"),
  /** When an owner scheduled the organization for deletion; it is locked since. */
  deletionRequestedAt: timestamp("deletion_requested_at"),
  /** When the organization and its data are erased, unless cancelled before. */
  deletionScheduledFor: timestamp("deletion_scheduled_for"),
  /** When owners were reminded that the deletion is three days out. */
  deletionReminderSentAt: timestamp("deletion_reminder_sent_at"),
});

export const members = pgTable(
  "members",
  {
    id: uuid("id")
      .default(sql`pg_catalog.gen_random_uuid()`)
      .primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: organizationRole().notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("members_organizationId_idx").on(table.organizationId),
    index("members_userId_idx").on(table.userId),
    uniqueIndex("members_organizationId_userId_uidx").on(
      table.organizationId,
      table.userId
    ),
    uniqueIndex("members_one_owner_per_organization_uidx")
      .on(table.organizationId)
      .where(sql`${table.role} = 'owner'`),
  ]
);

export const invitations = pgTable(
  "invitations",
  {
    id: uuid("id")
      .default(sql`pg_catalog.gen_random_uuid()`)
      .primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    email: text("email").notNull(),
    role: text("role"),
    status: text("status").default("pending").notNull(),
    expiresAt: timestamp("expires_at").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    inviterId: uuid("inviter_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
  },
  (table) => [
    index("invitations_organizationId_idx").on(table.organizationId),
    index("invitations_email_idx").on(table.email),
  ]
);
