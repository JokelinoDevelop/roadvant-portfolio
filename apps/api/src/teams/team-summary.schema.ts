import { z } from "zod";

/**
 * A team as other responses name it (a customer's teams, a member's teams).
 * Shared on purpose: every response that lists teams shows the same pair.
 */
export const teamSummarySchema = z.object({
  id: z.uuid(),
  name: z.string(),
});

export type TeamSummary = z.infer<typeof teamSummarySchema>;
