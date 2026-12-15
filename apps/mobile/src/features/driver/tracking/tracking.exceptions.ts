export class TrackingStorageError extends Error {
  constructor(cause: unknown) {
    super(
      "Tracking storage failed. Recording must stop; retained work needs inspection.",
      { cause }
    );

    this.name = "TrackingStorageError";
  }
}

export class TrackingStateError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TrackingStateError";
  }
}

/** A sync run that cannot make progress; its work stays queued for a later retry. */
export class TrackingSyncError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TrackingSyncError";
  }
}

export class TrackingCollectionError extends Error {
  constructor(message: string, cause?: unknown) {
    super(message, { cause });
    this.name = "TrackingCollectionError";
  }
}
