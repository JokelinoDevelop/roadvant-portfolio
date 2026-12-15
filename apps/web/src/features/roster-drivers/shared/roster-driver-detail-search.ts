// oxlint-disable promise/prefer-await-to-then -- These are Zod fallback schemas, not promises.
import { z } from "zod";

import {
  pageSchema,
  pageSizeSchema,
} from "@/features/deliveries/shared/delivery-list-search";

/** The loads card's tabs: every load, the open ones, the finished ones. */
export const rosterDriverLoadsViews = ["all", "current", "completed"] as const;

export type RosterDriverLoadsView = (typeof rosterDriverLoadsViews)[number];

/** The page's two views: the driver at a glance, and every load they ran. */
export const rosterDriverDetailTabs = ["overview", "loads"] as const;

export type RosterDriverDetailTab = (typeof rosterDriverDetailTabs)[number];

export const rosterDriverDetailSearchSchema = z.object({
  tab: z.enum(rosterDriverDetailTabs).default("overview").catch("overview"),
  /** Which of the driver's loads the Loads tab lists. */
  loads: z.enum(rosterDriverLoadsViews).default("all").catch("all"),
  /** The Loads tab's page; the data table reads these names. */
  page: pageSchema,
  pageSize: pageSizeSchema,
});

export type RosterDriverDetailSearch = z.infer<
  typeof rosterDriverDetailSearchSchema
>;
