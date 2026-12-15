import * as SecureStore from "expo-secure-store";

import { logger } from "@/lib/logger";

/**
 * The last acceptance answer the API gave each account on this phone, so a
 * driver who accepted can open the app offline (for example relaunching in a
 * dead zone mid-delivery). The server answer replaces it whenever it arrives;
 * a newer terms version then stops the driver at the review screen. Keyed by
 * account and holding no secret, so it needs no sign-out cleanup.
 */
function cacheKey(userId: string) {
  return `legal-accepted.${userId}`;
}

export function readCachedAcceptance(userId: string) {
  try {
    return SecureStore.getItem(cacheKey(userId)) === "true";
  } catch (error) {
    logger.warn("Reading the cached terms acceptance failed", error);

    return false;
  }
}

export async function writeCachedAcceptance(
  userId: string,
  hasAcceptedCurrent: boolean
) {
  try {
    await (hasAcceptedCurrent
      ? SecureStore.setItemAsync(cacheKey(userId), "true")
      : SecureStore.deleteItemAsync(cacheKey(userId)));
  } catch (error) {
    // Only offline start-up depends on it; the server stays the authority.
    logger.warn("Saving the cached terms acceptance failed", error);
  }
}
