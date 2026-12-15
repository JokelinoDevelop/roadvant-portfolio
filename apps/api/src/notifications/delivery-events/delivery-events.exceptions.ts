/** A fact topic reached the notification handler without a branch for it. */
export class UnknownDeliveryEventError extends Error {
  constructor(readonly topic: string) {
    super(`No notification mapping for delivery fact "${topic}"`);
    this.name = "UnknownDeliveryEventError";
  }
}
