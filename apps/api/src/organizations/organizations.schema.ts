import { z } from "zod";

// Slugs address the organization in URLs, so keep them lowercase, dash
// separated and free of leading/trailing/repeated dashes.
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/u;

export const organizationSlugSchema = z
  .string()
  .trim()
  .min(1, "Slug is required")
  .max(50, "Slug must be at most 50 characters")
  .regex(slugPattern, "Use lowercase letters, numbers and single dashes");
