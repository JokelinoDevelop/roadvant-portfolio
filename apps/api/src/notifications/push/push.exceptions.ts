/** Expo refused every message of a push for a reason other than a dead token. */
export class PushRejectedError extends Error {
  constructor(notificationId: string) {
    super(`Expo rejected the push for notification ${notificationId}`);
    this.name = "PushRejectedError";
  }
}
