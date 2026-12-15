// oxlint-disable promise/prefer-await-to-then -- These are Zod fallback schemas, not promises.
import { z } from "zod";

/** The page's two views: the team at a glance, and every change made to it. */
export const teamDetailTabs = ["overview", "activity"] as const;

export type TeamDetailTab = (typeof teamDetailTabs)[number];

export const teamDetailSearchSchema = z.object({
  tab: z.enum(teamDetailTabs).default("overview").catch("overview"),
});
