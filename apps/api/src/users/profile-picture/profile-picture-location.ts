import { DEFAULT_API_VERSION } from "@/common/bootstrap/configure-routing";
import { env } from "@/env";

/** Grouped per user so every stored picture of a user can be found and purged. */
export function profilePicturesPrefix(userId: string) {
  return `profile-pictures/${userId}/`;
}

export function profilePictureObjectKey(userId: string, pictureId: string) {
  return `${profilePicturesPrefix(userId)}${pictureId}.jpg`;
}

/**
 * The stable address stored in `user.image`. It points at this API, which
 * redirects to a short-lived storage link, so clients can render it like any
 * image URL while the bucket stays private. A new upload gets a new address,
 * so a replaced picture never lingers in a client's cache.
 */
export function profilePictureUrl(userId: string, pictureId: string) {
  return new URL(
    `/api/v${DEFAULT_API_VERSION}/profile-pictures/${userId}/${pictureId}`,
    env.API_URL
  ).toString();
}

/** The address of a stored picture, or null for a key that is not one. */
export function profilePictureUrlOfKey(userId: string, objectKey: string) {
  const pictureId = objectKey
    .slice(profilePicturesPrefix(userId).length)
    .replace(/\.jpg$/u, "");

  return objectKey === profilePictureObjectKey(userId, pictureId)
    ? profilePictureUrl(userId, pictureId)
    : null;
}
