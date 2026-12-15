import { ApiError } from "@roadvant/api-client";
import {
  organizationAc,
  organizationRoles,
} from "@roadvant/shared/organization-permissions";
import {
  adminClient,
  emailOTPClient,
  inferOrgAdditionalFields,
  organizationClient,
  phoneNumberClient,
} from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";

import { getIncomingCookie } from "@/lib/incoming-cookie";

const UNREACHABLE_MESSAGE =
  "We can’t reach Roadvant. Check your connection and try again.";

/** The status of a request that got no response. */
const UNKNOWN_STATUS = 0;

export const authClient = createAuthClient({
  baseURL: import.meta.env.VITE_API_URL,
  fetchOptions: {
    credentials: "include",
    customFetchImpl: async (input, init) => {
      try {
        return await fetch(input, init);
      } catch (error) {
        // Fetch rejects network failures with TypeError. Normalize only at
        // this transport boundary so errors in hooks and callbacks stay visible,
        // and say what happened: the browser's own "Failed to fetch" is shown
        // to the user as it is.
        if (error instanceof TypeError) {
          throw new ApiError(UNREACHABLE_MESSAGE, UNKNOWN_STATUS);
        }

        throw error;
      }
    },
    // `credentials` covers the browser; SSR has no cookie jar, so route guards
    // calling `getSession()` on the server need the incoming cookie forwarded.
    onRequest: (context) => {
      const cookie = getIncomingCookie();

      if (cookie) {
        context.headers.set("cookie", cookie);
      }
    },
  },
  plugins: [
    adminClient(),
    emailOTPClient(),
    phoneNumberClient(),
    organizationClient({
      ac: organizationAc,
      roles: organizationRoles,
      // Mirrors the API's organization `additionalFields`.
      schema: inferOrgAdditionalFields({
        organization: {
          additionalFields: {
            timeZone: { required: false, type: "string" },
            autoStopProgressEnabled: { required: false, type: "boolean" },
            approachEmailsEnabled: { required: false, type: "boolean" },
            delayEmailsEnabled: { required: false, type: "boolean" },
            contactPhone: { required: false, type: "string" },
            contactEmail: { required: false, type: "string" },
          },
        },
      }),
    }),
  ],
});
