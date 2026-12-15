/** The routing service could not answer this request; the job retries. */
export class RoutingUnavailableError extends Error {
  /**
   * Whether the same request may succeed later without a change to the route:
   * outages, rate or daily quota limits, and a key that is fixed later. False
   * for a request the service will always refuse (e.g. too many waypoints).
   */
  readonly recoverable: boolean;

  constructor(detail: string, status: number) {
    super(`Routing service failed: ${detail}`);
    this.name = "RoutingUnavailableError";
    this.recoverable = isRecoverableStatus(status);
  }
}

/** Auth, quota, rate-limit and server failures clear without a route change. */
function isRecoverableStatus(status: number) {
  return [401, 403, 408, 429].includes(status) || status >= 500;
}
