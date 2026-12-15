import {
  MAX_PROFILE_PICTURE_BYTES,
  PROFILE_PICTURE_CONTENT_TYPE,
} from "@roadvant/shared/profile-pictures";
import { createZodDto } from "nestjs-zod";
import { z } from "zod";

import { isoDateTimeSchema } from "@/common/schemas/date.schema";

export const requestProfilePictureUploadSchema = z.strictObject({
  contentType: z.literal(PROFILE_PICTURE_CONTENT_TYPE),
  byteSize: z.number().int().positive().max(MAX_PROFILE_PICTURE_BYTES),
});

export class RequestProfilePictureUploadDto extends createZodDto(
  requestProfilePictureUploadSchema
) {}

export type RequestProfilePictureUpload = z.infer<
  typeof requestProfilePictureUploadSchema
>;

export const profilePictureUploadResponseSchema = z.object({
  /** Send it back to save the picture once the upload has finished. */
  pictureId: z.uuid(),
  /** PUT the file to `url` with the declared `Content-Type` before it expires. */
  upload: z.object({ url: z.url(), expiresAt: isoDateTimeSchema }),
});

export class ProfilePictureUploadResponseDto extends createZodDto(
  profilePictureUploadResponseSchema
) {}

export type ProfilePictureUploadResponseInput = z.input<
  typeof profilePictureUploadResponseSchema
>;

export const saveProfilePictureSchema = z.strictObject({
  pictureId: z.uuid(),
});

export class SaveProfilePictureDto extends createZodDto(
  saveProfilePictureSchema
) {}

export const profilePictureResponseSchema = z.object({
  /** The user's picture URL, as Better Auth reports it in `user.image`. */
  image: z.url(),
});

export class ProfilePictureResponseDto extends createZodDto(
  profilePictureResponseSchema
) {}

export type ProfilePictureResponseInput = z.input<
  typeof profilePictureResponseSchema
>;
