import type { IncomingHttpHeaders } from "node:http";

/** The parts of an Express request the middleware reads and writes. */
type ForwardedRequest = {
  headers: IncomingHttpHeaders;
  ip?: string;
};

/**
 * Carries the client address Express resolved to Better Auth, which sees only
 * headers and so would otherwise read `X-Forwarded-For` itself. Express
 * already honours `TRUST_PROXY`; reading its answer keeps one rule for who
 * the client is, for the API's rate limit and Better Auth's alike.
 */
export const CLIENT_IP_HEADER = "x-roadvant-client-ip";

/** Better Auth reads the client address from `CLIENT_IP_HEADER` alone. */
export const AUTH_IP_ADDRESS_OPTIONS = {
  ipAddressHeaders: [CLIENT_IP_HEADER],
};

/**
 * Runs before Better Auth handles a request. Always overwrites the header, so
 * a value the client sent never reaches Better Auth.
 */
export function forwardClientIp(
  request: ForwardedRequest,
  next: () => void
): void {
  if (request.ip) {
    request.headers[CLIENT_IP_HEADER] = request.ip;
  } else {
    Reflect.deleteProperty(request.headers, CLIENT_IP_HEADER);
  }

  next();
}
