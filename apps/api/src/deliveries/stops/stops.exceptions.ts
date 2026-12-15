import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from "@nestjs/common";
import { MAX_STOPS_PER_DELIVERY } from "@roadvant/shared/stop-limits";

export class DeliveryMilestonesCannotBeChangedException extends ConflictException {
  constructor() {
    super("Milestones cannot be changed for this delivery");
  }
}

export class StopNotFoundException extends NotFoundException {
  constructor() {
    super("Stop not found");
  }
}

export class DepartureBeforeArrivalException extends ConflictException {
  constructor() {
    super("Departure cannot be before arrival");
  }
}

export class ArrivalAfterDepartureException extends ConflictException {
  constructor() {
    super("Arrival cannot be cleared or moved after departure");
  }
}

export class DuplicateStopIdException extends BadRequestException {
  constructor() {
    super("Stop plan contains a duplicate stop ID");
  }
}

export class UnknownStopTimeZoneException extends BadRequestException {
  constructor() {
    super("Stop has an unknown IANA time zone");
  }
}

export class InvalidStopAppointmentRangeException extends BadRequestException {
  constructor() {
    super("Appointment end must be after appointment start");
  }
}

export class StopDoesNotBelongToDeliveryException extends ConflictException {
  constructor() {
    super("A stop in this plan is no longer available for this delivery");
  }
}

export class IncompleteStopsForActiveRequestException extends ConflictException {
  constructor() {
    super(
      "Every stop needs a complete address while a driver request is active"
    );
  }
}

export class StopWithMilestoneCannotBeRemovedException extends ConflictException {
  constructor() {
    super("A stop with a current milestone cannot be removed");
  }
}

export class MilestoneHistoryInsertReturnedNoRowError extends Error {
  constructor() {
    super("Milestone history insert returned no row");
    this.name = "MilestoneHistoryInsertReturnedNoRowError";
  }
}

export class StopLimitExceededException extends ConflictException {
  constructor() {
    super(`A delivery cannot have more than ${MAX_STOPS_PER_DELIVERY} stops`);
  }
}

export class StopMilestoneAlreadyRecordedException extends ConflictException {
  constructor() {
    super("Milestone already recorded");
  }
}

export class StopArrivalRequiredBeforeDepartureException extends ConflictException {
  constructor() {
    super("Arrival is required before departure");
  }
}
