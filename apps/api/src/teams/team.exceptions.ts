import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from "@nestjs/common";

/** Missing teams and another tenant's look alike. */
export class TeamNotFoundException extends NotFoundException {
  constructor() {
    super("Team not found");
  }
}

export class TeamNameAlreadyExistsException extends ConflictException {
  constructor() {
    super("A team with this name already exists");
  }
}

/** Missing members and another tenant's look alike. */
export class TeamMemberNotFoundException extends NotFoundException {
  constructor() {
    super("Member not found");
  }
}

export class CustomerAccessFixedForRoleException extends ConflictException {
  constructor() {
    super("Owners and managers always see every customer");
  }
}

export class CustomerTeamRequiredException extends ForbiddenException {
  constructor() {
    super(
      "You can only add customers to your own teams, and you are not on a team"
    );
  }
}

export class CustomerTeamChoiceRequiredException extends BadRequestException {
  constructor() {
    super("Choose which of your teams the customer joins");
  }
}

export class CustomerTeamNotAllowedException extends ForbiddenException {
  constructor() {
    super("Only owners and managers can add customers to other teams");
  }
}
