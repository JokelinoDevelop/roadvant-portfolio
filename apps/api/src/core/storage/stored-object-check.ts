import type { StoredObject } from "./object-storage";

export type StoredObjectCheck = "match" | "missing" | "mismatch";

/**
 * Whether storage holds exactly the object a client declared before its
 * presigned upload. Size and type are signed into the upload URL, so a
 * mismatch means the object came from somewhere else.
 */
export function checkStoredObject(
  declared: { byteSize: number; contentType: string },
  stored: StoredObject | undefined
): StoredObjectCheck {
  if (!stored) {
    return "missing";
  }

  return stored.byteSize === declared.byteSize &&
    stored.contentType === declared.contentType
    ? "match"
    : "mismatch";
}
