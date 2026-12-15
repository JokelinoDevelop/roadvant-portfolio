// React Native's Android HTTP client has no read timeout, so a stalled connection would never settle.
const TRACKING_REQUEST_TIMEOUT_MS = 30_000;

/**
 * Bounds one tracking request. On timeout the request is aborted and rejects,
 * which sync treats as a transient failure instead of waiting forever.
 */
export async function withRequestTimeout<T>(
  request: (signal: AbortSignal) => Promise<T>
) {
  const controller = new AbortController();

  const timer = setTimeout(
    () => controller.abort(),
    TRACKING_REQUEST_TIMEOUT_MS
  );

  try {
    return await request(controller.signal);
  } finally {
    clearTimeout(timer);
  }
}
