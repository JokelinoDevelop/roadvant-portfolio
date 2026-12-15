import { trackingStore } from "../tracking/storage/tracking-database";
import { stopTracking } from "../tracking/tracking-runtime";

/**
 * Stop this phone's recording for the delivery, if it is recording. The local
 * boundary is durable even offline; the server stop follows on the next sync.
 */
export async function stopOwnTracking(accountId: string, requestId: string) {
  const store = await trackingStore();
  const session = store.collectorSession();

  if (session?.accountId !== accountId || session.requestId !== requestId) {
    return;
  }

  await stopTracking(session.id);
}
