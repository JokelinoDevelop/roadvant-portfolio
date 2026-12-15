import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
} from "@nestjs/common";

/** Only a load on the road has a delay to report. */
export class CustomerNoticeNotActiveException extends ConflictException {
  constructor() {
    super("Only an active load can send a delay notice");
  }
}

/** The notice states the new estimate, so it needs one. */
export class CustomerNoticeNoEtaException extends ConflictException {
  constructor() {
    super(
      "The truck is not reporting its location, so there is no arrival estimate. Enter the expected arrival time"
    );
  }
}

/** A typed estimate has to be a time the customer can still plan around. */
export class CustomerNoticeEtaOutOfRangeException extends BadRequestException {
  constructor() {
    super("The expected arrival must be later than now and within two weeks");
  }
}

/** Keeps a double click or an impatient retry from mailing the customer twice. */
export class CustomerNoticeTooSoonException extends HttpException {
  constructor() {
    super(
      "A delay notice was sent a moment ago. Wait a few minutes before sending another",
      HttpStatus.TOO_MANY_REQUESTS
    );
  }
}

/** No recipient's mail server accepted the notice, so nothing was recorded. */
export class CustomerNoticeNotSentException extends BadGatewayException {
  constructor() {
    super("The delay notice could not be emailed. Try again");
  }
}

/** An insert that returns no row is a server fault, never a client error. */
export class CustomerNoticeInsertReturnedNoRowError extends Error {
  constructor() {
    super("Inserting a customer notice returned no row");
    this.name = "CustomerNoticeInsertReturnedNoRowError";
  }
}
