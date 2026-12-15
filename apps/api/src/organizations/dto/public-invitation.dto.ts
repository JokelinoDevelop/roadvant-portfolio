import { createZodDto } from "nestjs-zod";
import { z } from "zod";

/**
 * What the invitation page shows before anyone signs in. Whoever holds the
 * link reads it, so it carries only what the invitation email already said,
 * plus whether to offer sign-in or sign-up.
 */
export const publicInvitationResponseSchema = z.object({
  organizationName: z.string(),
  /** The address the invitation was sent to; only that account can accept. */
  invitedEmail: z.email(),
  /** Whether that address already has an account to sign in to. */
  hasAccount: z.boolean(),
});

export class PublicInvitationResponseDto extends createZodDto(
  publicInvitationResponseSchema
) {}

export type IPublicInvitationResponseInput = z.input<
  typeof publicInvitationResponseSchema
>;
