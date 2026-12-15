export class EmailDispatchActivityMissingDeliveryError extends Error {
  constructor() {
    super("Email dispatch activity has no delivery");
    this.name = "EmailDispatchActivityMissingDeliveryError";
  }
}

export class EmailDispatchInsertReturnedNoRowError extends Error {
  constructor() {
    super("Email dispatch insert returned no row");
    this.name = "EmailDispatchInsertReturnedNoRowError";
  }
}
