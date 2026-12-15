import type { BetterAuthOptions } from "better-auth";

import { env } from "@/env";

import { AUTH_IP_ADDRESS_OPTIONS } from "./client-ip";

/** Cookies, id generation and database-backed sessions. */
export const authSessionOptions = {
  advanced: {
    crossSubDomainCookies: {
      enabled: true,
    },
    database: {
      generateId: "uuid",
    },
    // Better Auth rate-limits by the address Express resolved (`client-ip.ts`).
    ipAddress: AUTH_IP_ADDRESS_OPTIONS,
    useSecureCookies: env.NODE_ENV === "production",
  },
  session: {
    expiresIn: 60 * 60 * 24 * 7, // 7 days
    storeSessionInDatabase: true,
    updateAge: 60 * 60 * 24, // refresh once per day,
  },
} satisfies Pick<BetterAuthOptions, "advanced" | "session">;
