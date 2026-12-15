/**
 * Matches the bearer token segment of a public tracking URL. Case-insensitive
 * because Express routes `/PUBLIC/Tracking/...` to the same handler.
 */
const PUBLIC_TRACKING_TOKEN = /(?<prefix>\/public\/tracking\/)[^/?#]+/iu;

/**
 * Replaces credentials carried in a URL path before it is logged. The public
 * tracking token grants access to a shipment, so it must never reach the logs.
 */
export function redactUrlCredentials(url: string) {
  return url.replace(PUBLIC_TRACKING_TOKEN, "$<prefix>[redacted]");
}

type SerializedRequest = { url: string; params?: unknown };

/**
 * The request as it is logged, without credentials. Route params are dropped:
 * the global logging middleware matches every path as a wildcard, so its
 * params repeat each URL segment, the token included, and add nothing else.
 */
export function redactRequestForLog<Request extends SerializedRequest>({
  params: _params,
  ...request
}: Request) {
  return { ...request, url: redactUrlCredentials(request.url) };
}
