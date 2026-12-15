import { ConflictException } from "@nestjs/common";

/** The documents changed after the user opened them; they must review again. */
export class LegalVersionNotCurrentException extends ConflictException {
  constructor() {
    super("These terms have been updated. Review the current version.");
  }
}
