import { createZodDto } from "nestjs-zod";
import { z } from "zod";

const blockerSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("organization_owner"),
    /** The organization that would be left without an owner. */
    organizationName: z.string(),
  }),
  z.object({
    kind: z.literal("delivery_in_progress"),
    /** A delivery the driver started and has not finished. */
    loadNumber: z.string(),
  }),
]);

export const accountDeletionPreviewSchema = z.object({
  /** What must be resolved first; deletion is refused while any remain. */
  blockers: z.array(blockerSchema),
  /**
   * Pending requests and accepted requests not yet started that deleting will
   * decline or withdraw, telling each broker.
   */
  releasableRequestCount: z.number().int().nonnegative(),
});

export class AccountDeletionPreviewDto extends createZodDto(
  accountDeletionPreviewSchema
) {}

export type AccountDeletionPreviewInput = z.input<
  typeof accountDeletionPreviewSchema
>;

export const deleteAccountSchema = z.strictObject({
  /** The code emailed by `POST /account/deletion/code`. */
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/u, "Enter the 6-digit code"),
});

export class DeleteAccountDto extends createZodDto(deleteAccountSchema) {}

export type DeleteAccount = z.infer<typeof deleteAccountSchema>;
