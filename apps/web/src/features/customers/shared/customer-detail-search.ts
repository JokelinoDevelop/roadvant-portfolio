// oxlint-disable promise/prefer-await-to-then -- These are Zod fallback schemas, not promises.
import { z } from "zod";

import {
  pageSchema,
  pageSizeSchema,
} from "@/features/deliveries/shared/delivery-list-search";

import { customerPerformancePeriods } from "./customer-performance-period";

/** The loads card's tabs: every load, the open ones, the finished ones. */
export const customerLoadsViews = ["all", "current", "completed"] as const;

export type CustomerLoadsView = (typeof customerLoadsViews)[number];

/** The page's two views: the customer at a glance, and every load booked for it. */
export const customerDetailTabs = ["overview", "loads"] as const;

export type CustomerDetailTab = (typeof customerDetailTabs)[number];

export const customerDetailSearchSchema = z.object({
  tab: z.enum(customerDetailTabs).default("overview").catch("overview"),
  /** Which of the customer's loads the Loads tab lists. */
  loads: z.enum(customerLoadsViews).default("all").catch("all"),
  /** Whether the saved places include archived ones. */
  archivedLocations: z.boolean().default(false).catch(false),
  /** Whether the contacts include archived people. */
  archivedContacts: z.boolean().default(false).catch(false),
  /** The period the page's numbers cover. */
  period: z.enum(customerPerformancePeriods).default("all").catch("all"),
  /** The Loads tab's page; the data table reads these names. */
  page: pageSchema,
  pageSize: pageSizeSchema,
});

export type CustomerDetailSearch = z.infer<typeof customerDetailSearchSchema>;
