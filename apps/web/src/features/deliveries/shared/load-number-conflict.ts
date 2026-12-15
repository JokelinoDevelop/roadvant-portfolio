import { ApiError } from "@roadvant/api-client";

/** The API's "load number taken" message, when `error` is that conflict. */
export function loadNumberConflictMessage(error: Error) {
  if (!(error instanceof ApiError) || error.status !== 409) {
    return null;
  }

  return (
    error.issues.find((issue) => issue.path === "loadNumber")?.message ?? null
  );
}
