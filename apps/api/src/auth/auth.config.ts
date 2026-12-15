import { expo } from "@better-auth/expo";
import { UserSession } from "@thallesp/nestjs-better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { betterAuth } from "better-auth/minimal";
import { admin as adminPlugin, openAPI } from "better-auth/plugins";

import type { DatabaseService } from "@/core/database/database.provider";
import { env } from "@/env";
import type { InvitationGrantsService } from "@/teams/invitation-grants/invitation-grants.service";

import * as schema from "../core/database/schemas/auth.table";
import { createBeforeHook } from "./auth-before-hook";
import { createDatabaseHooks } from "./auth-database-hooks";
import { createEmailOtpPlugin } from "./auth-email-otp";
import { createEmailAndPasswordOptions } from "./auth-email-password";
import type { AuthEmails } from "./auth-emails";
import { createOrganizationPlugin } from "./auth-organization";
import { createPhoneNumberPlugin } from "./auth-phone-number";
import { authSessionOptions } from "./auth-session";
import { socialProviders } from "./auth-social-providers";
import { authUserOptions } from "./auth-user";
import { globalAc, globalRoles } from "./global.permissions";
import type { GlobalRole } from "./global.permissions";
import type { SmsSender } from "./sms/sms-sender";

/**
 * Builds Better Auth. Each concern lives in its own `auth-*.ts` file; this is
 * where they are put together. The app calls it from `AuthModule.forRootAsync`
 * with Nest's providers; `auth.cli.ts` calls it for schema generation and the
 * seed.
 */
export function createAuth({
  database,
  emails,
  smsSender,
  invitationGrants,
}: {
  /** The app's injected connection, or `cliDatabase` for the CLI. */
  database: DatabaseService;
  emails: AuthEmails;
  /** `null` turns phone verification off: OTP sends are rejected. */
  smsSender: SmsSender | null;
  /**
   * Applies an accepted invitation's customer access and teams. Absent for
   * the CLI, which accepts no invitations.
   */
  invitationGrants?: Pick<InvitationGrantsService, "applyAccepted">;
}) {
  return betterAuth({
    ...authSessionOptions,
    appName: "Roadvant",
    baseURL: env.API_URL,
    database: drizzleAdapter(database, {
      provider: "pg",
      schema, // pass your schema explicitly so the adapter doesn't have to introspect
      usePlural: true,
    }),
    disabledPaths: [
      "/organization/cancel-invitation",
      "/organization/invite-member",
      "/organization/list-invitations",
      // Accounts are deleted through `DELETE /users/:id` and the account's own
      // deletion flow, which erase stored files and keep business records.
      "/admin/remove-user",
      "/delete-user",
      // Users are read, created and changed through `/users`, which applies
      // `UsersPolicy` and the directory's visibility. Better Auth's own
      // versions know one admin level: left open, an admin could list
      // superadmins, promote themselves or set a superadmin's password.
      "/admin/create-user",
      "/admin/get-user",
      "/admin/list-users",
      "/admin/set-role",
      "/admin/set-user-password",
      "/admin/update-user",
      // Organizations are deleted through `organizations/deletion`, which
      // erases stored files and keeps the 30-day grace period.
      "/organization/delete",
      // Phone numbers are verified contact details, never a sign-in method.
      "/sign-in/phone-number",
      "/phone-number/request-password-reset",
      "/phone-number/reset-password",
    ],
    hooks: {
      before: createBeforeHook({ database, smsSender }),
    },
    databaseHooks: createDatabaseHooks(database),
    emailAndPassword: createEmailAndPasswordOptions(emails),
    plugins: [
      expo(), // Expo plugin needed for the mobile app
      createOrganizationPlugin(emails, invitationGrants),
      createEmailOtpPlugin(emails),
      openAPI({
        disableDefaultReference: env.NODE_ENV === "production",
      }),
      createPhoneNumberPlugin(smsSender),
      adminPlugin({
        ac: globalAc,
        adminRoles: ["admin", "superadmin"],
        roles: globalRoles,
      }),
    ],
    // Better Auth enforces these in production; codes cost money and invite
    // brute force, so sends are much tighter than the plugin's default.
    rateLimit: {
      customRules: {
        "/phone-number/send-otp": { max: 3, window: 60 },
        "/phone-number/verify": { max: 10, window: 60 },
      },
    },
    secret: env.BETTER_AUTH_SECRET,
    socialProviders,
    user: authUserOptions,
    trustedOrigins: [
      ...env.ALLOWED_ORIGINS,
      // Development mode - Expo's exp:// scheme with local IP ranges
      ...(env.NODE_ENV === "development"
        ? [
            "exp://", // Trust all Expo URLs (prefix matching)
            "exp://**", // Trust all Expo URLs (wildcard matching)
            "exp://192.168.*.*:*/**", // Trust 192.168.x.x IP range with any port and path
          ]
        : []),
    ],
  });
}

export type Auth = ReturnType<typeof createAuth>;

export type BetterAuthOrganization = Awaited<
  ReturnType<Auth["api"]["createOrganization"]>
>;

export type AppSession = Omit<UserSession, "user"> & {
  user: Omit<UserSession["user"], "role"> & {
    role: GlobalRole;
  };
};
