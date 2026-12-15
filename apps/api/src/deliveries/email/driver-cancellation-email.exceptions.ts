export class CancellationEmailActivityMissingDeliveryError extends Error {
  constructor() {
    super("Cancellation email outcome has no delivery");
    this.name = "CancellationEmailActivityMissingDeliveryError";
  }
}
