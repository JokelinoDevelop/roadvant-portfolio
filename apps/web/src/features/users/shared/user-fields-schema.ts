import { z } from "zod";

import { userRoleSchema } from "./user-role";

export const userFieldsSchema = z.object({
  email: z.email("Enter a valid email address"),
  name: z
    .string()
    .trim()
    .min(1, "Name is required")
    .max(100, "Name must be at most 100 characters"),
  role: userRoleSchema,
});
