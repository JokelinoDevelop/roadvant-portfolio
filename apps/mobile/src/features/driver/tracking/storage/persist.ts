import {
  TrackingStateError,
  TrackingStorageError,
} from "../tracking.exceptions";

/** Normalizes driver/SQLite failures into one storage error; state errors pass through. */
export function persist<T>(operation: () => T): T {
  try {
    return operation();
  } catch (error) {
    if (
      error instanceof TrackingStateError ||
      error instanceof TrackingStorageError
    ) {
      throw error;
    }

    throw new TrackingStorageError(error);
  }
}
