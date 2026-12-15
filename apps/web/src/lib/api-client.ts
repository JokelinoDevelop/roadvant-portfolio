import { client, configureApiClient } from "@roadvant/api-client";

import { getIncomingClientIp } from "./incoming-client-ip";
import { getIncomingCookie } from "./incoming-cookie";

/**
 * Points the generated SDK at the API and teaches it to authenticate during
 * SSR. Called once per router (see `router.tsx`).
 *
 * The cookie interceptor lives here rather than in `@roadvant/api-client`
 * because that package is also consumed by `apps/mobile` — pulling a
 * `@tanstack/react-start` import into it would break the Expo build.
 */
export function setupApiClient() {
  configureApiClient({
    baseUrl: import.meta.env.VITE_API_URL,
  });

  client.interceptors.request.use((request) => {
    const clientIp = getIncomingClientIp();

    // Lets the API rate-limit this visitor rather than the web server.
    if (clientIp) {
      request.headers.set("x-forwarded-for", clientIp);
    }

    // Public calls (`credentials: "omit"`) must never carry a session.
    if (request.credentials === "omit") {
      return request;
    }

    const cookie = getIncomingCookie();

    // Only ever set on the server: `Cookie` is a forbidden header name in the
    // browser, where the fetch credentials mode attaches it instead.
    if (cookie) {
      request.headers.set("cookie", cookie);
    }

    return request;
  });
}
