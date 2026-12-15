import { randomUUID } from "node:crypto";

import { Transactional } from "@nestjs-cls/transactional";
import { Injectable, Logger } from "@nestjs/common";
import {
  MAX_PROFILE_PICTURE_BYTES,
  PROFILE_PICTURE_CONTENT_TYPE,
} from "@roadvant/shared/profile-pictures";

import { ObjectStorage } from "@/core/storage/object-storage";

import type { RequestProfilePictureUpload } from "./dto/profile-picture.dto";
import {
  profilePictureObjectKey,
  profilePicturesPrefix,
  profilePictureUrl,
  profilePictureUrlOfKey,
} from "./profile-picture-location";
import {
  ProfilePictureMismatchException,
  ProfilePictureNotFoundException,
  ProfilePictureNotStoredException,
} from "./profile-picture.exceptions";
import { ProfilePictureRepository } from "./profile-picture.repository";

/** Upload links are short-lived; the client asks again when one expires. */
export const PROFILE_PICTURE_UPLOAD_URL_TTL_SECONDS = 15 * 60;

/** How long a redirect to a picture stays valid, and may be cached. */
export const PROFILE_PICTURE_VIEW_URL_TTL_SECONDS = 60 * 60;

/**
 * A user's own profile picture, shown wherever brokers and drivers appear.
 * The file goes straight from the client to object storage: the API issues an
 * upload link, then confirms the object on save and points `user.image` at it.
 * Each user keeps at most one stored picture; older ones are deleted on save.
 */
@Injectable()
export class ProfilePictureService {
  private readonly logger = new Logger(ProfilePictureService.name);

  constructor(
    private readonly profilePictureRepository: ProfilePictureRepository,
    private readonly storage: ObjectStorage
  ) {}

  /** A presigned PUT for a new picture; nothing changes until it is saved. */
  async requestUpload(userId: string, upload: RequestProfilePictureUpload) {
    const pictureId = randomUUID();

    const url = await this.storage.createUploadUrl(
      profilePictureObjectKey(userId, pictureId),
      upload,
      PROFILE_PICTURE_UPLOAD_URL_TTL_SECONDS
    );

    const expiresAt = new Date(
      Date.now() + PROFILE_PICTURE_UPLOAD_URL_TTL_SECONDS * 1000
    );

    return { pictureId, upload: { url, expiresAt } };
  }

  /**
   * Make an uploaded picture the user's picture and delete the ones it
   * replaces. Saving the same picture again is harmless. An object that is
   * not an accepted image is discarded so the client can upload again.
   */
  async save(userId: string, pictureId: string) {
    const image = await this.saveUploadedPicture(userId, pictureId);
    await this.deleteUnusedPicturesBestEffort(userId);

    return { image };
  }

  /** Clear the user's picture, whether uploaded here or set by a sign-in provider. */
  async remove(userId: string) {
    await this.profilePictureRepository.updateImage(userId, null);
    await this.deleteUnusedPicturesBestEffort(userId);
  }

  /**
   * A short-lived link to the user's current picture. Replaced and removed
   * pictures look missing even if their file has not been deleted yet.
   */
  async createViewUrl(userId: string, pictureId: string) {
    const user = await this.profilePictureRepository.findImage(userId);

    if (user?.image !== profilePictureUrl(userId, pictureId)) {
      throw new ProfilePictureNotFoundException();
    }

    return this.storage.createDownloadUrl(
      profilePictureObjectKey(userId, pictureId),
      PROFILE_PICTURE_VIEW_URL_TTL_SECONDS
    );
  }

  /**
   * Holds the user's row lock from the storage check to the update, so a
   * concurrent cleanup cannot delete this object between the two.
   */
  @Transactional()
  private async saveUploadedPicture(userId: string, pictureId: string) {
    await this.profilePictureRepository.lockUser(userId);

    const objectKey = profilePictureObjectKey(userId, pictureId);
    const stored = await this.storage.head(objectKey);

    if (!stored) {
      throw new ProfilePictureNotStoredException();
    }

    if (
      stored.contentType !== PROFILE_PICTURE_CONTENT_TYPE ||
      stored.byteSize > MAX_PROFILE_PICTURE_BYTES
    ) {
      await this.deleteRejectedPictureBestEffort(userId, objectKey);

      throw new ProfilePictureMismatchException();
    }

    const image = profilePictureUrl(userId, pictureId);
    await this.profilePictureRepository.updateImage(userId, image);

    return image;
  }

  private async deleteUnusedPicturesBestEffort(userId: string) {
    try {
      await this.deleteUnusedPictures(userId);
    } catch (error) {
      // The user's picture is already updated, and pictures it no longer
      // points at are never served; leftovers go with the next change.
      this.logger.warn(
        `Could not delete unused profile pictures of user ${userId}: ${String(error)}`
      );
    }
  }

  /**
   * Delete every stored picture except the one `user.image` points at, under
   * the user's row lock so no save is between its storage check and its
   * update. Also removes uploads that were never saved; one still in flight
   * is removed too, and saving it then reports that it was not stored.
   */
  @Transactional()
  private async deleteUnusedPictures(userId: string) {
    const user = await this.profilePictureRepository.lockUser(userId);

    const objectKeys = await this.storage.listKeys(
      profilePicturesPrefix(userId)
    );

    const unused = objectKeys.filter((objectKey) => {
      const url = profilePictureUrlOfKey(userId, objectKey);

      return url === null || url !== user?.image;
    });

    await this.storage.deleteMany(unused);
  }

  /** A rejected picture is never served, so a failed delete only leaves it for the next cleanup. */
  private async deleteRejectedPictureBestEffort(
    userId: string,
    objectKey: string
  ) {
    try {
      await this.storage.deleteMany([objectKey]);
    } catch (error) {
      this.logger.warn(
        `Could not delete a rejected profile picture of user ${userId}: ${String(error)}`
      );
    }
  }
}
