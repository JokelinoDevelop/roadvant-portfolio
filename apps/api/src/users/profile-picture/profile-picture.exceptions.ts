import { ConflictException, NotFoundException } from "@nestjs/common";

/** Save ran before storage had the object; the client uploads again. */
export class ProfilePictureNotStoredException extends ConflictException {
  constructor() {
    super("The picture has not been uploaded yet");
  }
}

/** The stored object was discarded; the client uploads the picture again. */
export class ProfilePictureMismatchException extends ConflictException {
  constructor() {
    super("The uploaded picture is not an accepted image");
  }
}

/** A replaced, removed or never-saved picture looks the same as a missing one. */
export class ProfilePictureNotFoundException extends NotFoundException {
  constructor() {
    super("Profile picture not found");
  }
}
