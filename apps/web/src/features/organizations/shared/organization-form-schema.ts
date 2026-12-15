import { z } from "zod";

// Slugs address the organization in URLs, so keep them lowercase, dash
// separated and free of leading/trailing/repeated dashes.
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/u;

/**
 * The organization form, shared by create and edit: both assign an owner,
 * because an organization can lose its owner when that user is deleted.
 */
export const organizationFormSchema = z.object({
  logo: z.union([z.literal(""), z.url("Enter a valid URL")]),
  name: z
    .string()
    .trim()
    .min(1, "Name is required")
    .max(100, "Name must be at most 100 characters"),
  slug: z
    .string()
    .trim()
    .min(1, "Slug is required")
    .max(50, "Slug must be at most 50 characters")
    .regex(slugPattern, "Use lowercase letters, numbers and single dashes"),
  userId: z.string().min(1, "Select an owner"),
});

export type OrganizationFormValues = z.infer<typeof organizationFormSchema>;

/**
 * A name as its slug: "Acme Logistics, Inc." becomes "acme-logistics-inc",
 * and accents are dropped rather than their letters ("Ünal" is "unal"). A name
 * with no Latin letters or digits gives nothing, and the admin types a slug.
 */
export function slugFromOrganizationName(name: string) {
  return name
    .normalize("NFKD")
    .replaceAll(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/gu, "-")
    .replaceAll(/^-+|-+$/gu, "");
}
