import { z } from "zod";

import {
  DEFAULT_PAGE_SIZE,
  PAGE_SIZE_OPTIONS,
} from "@/components/table/page-size-options";

import { deliverySorts } from "./delivery-list-sort";
import type { DeliveryListView } from "./delivery-list-views";
import { deliveryListViews } from "./delivery-list-views";
import { scheduleSpans } from "./schedule-span";

/** A supported page size; a missing or mistyped one falls back to the default. */
export const pageSizeSchema = z.coerce
  .number()
  .int()
  .refine((size) => PAGE_SIZE_OPTIONS.some((option) => option === size), {
    error: "Choose a supported page size.",
  })
  .default(DEFAULT_PAGE_SIZE)
  // Zod catch supplies a fallback for invalid URL input, not a Promise handler.
  // oxlint-disable-next-line promise/prefer-await-to-then
  .catch(DEFAULT_PAGE_SIZE);

/**
 * The dispatch board's page size: enough loads to work a day from one
 * scrolling list. A missing or mistyped size falls back to it.
 */
export const BOARD_PAGE_SIZE = 50;

const boardPageSizeSchema = z.coerce
  .number()
  .int()
  .refine((size) => PAGE_SIZE_OPTIONS.some((option) => option === size), {
    error: "Choose a supported page size.",
  })
  .default(BOARD_PAGE_SIZE)
  // oxlint-disable-next-line promise/prefer-await-to-then -- A Zod fallback for invalid URL input.
  .catch(BOARD_PAGE_SIZE);

/** A page from 1 up; a missing or mistyped one falls back to the first. */
export const pageSchema = z.coerce
  .number()
  .int()
  .min(1)
  .default(1)
  // oxlint-disable-next-line promise/prefer-await-to-then -- A Zod fallback for invalid URL input.
  .catch(1);

/**
 * One of `values` from the URL, or nothing: a stale or mistyped value falls
 * back to the default instead of failing the whole route.
 */
function optionalEnum<const TValues extends readonly [string, ...string[]]>(
  values: TValues
) {
  const schema = z.enum(values);

  return z.preprocess(
    (value) => (schema.safeParse(value).success ? value : undefined),
    schema.optional()
  );
}

/** A uuid from the URL, or nothing: a stale or mistyped id never fails the route. */
const optionalUuid = z.preprocess(
  (value) => (z.uuid().safeParse(value).success ? value : undefined),
  z.uuid().optional()
);

/** A calendar day ("2026-12-04") from the URL, or nothing: a mistyped one drops the filter. */
const optionalDay = z.preprocess(
  (value) => (z.iso.date().safeParse(value).success ? value : undefined),
  z.iso.date().optional()
);

export const deliveryListSearchSchema = z.object({
  page: pageSchema,
  pageSize: boardPageSizeSchema,
  search: z.string().default(""),
  /** Absent means the default view, Ongoing. */
  status: optionalEnum(deliveryListViews),
  /** The list's ordering; absent means the view's own default. */
  sort: optionalEnum(deliverySorts),
  /** The board as a list, a map or a week's schedule; absent means the list. */
  layout: optionalEnum(["list", "map", "schedule"]),
  /** The schedule's first day; absent means today. */
  from: optionalDay,
  /** The schedule as one day by the hour or a week; absent means a week. */
  span: optionalEnum(scheduleSpans),
  /** The load selected on the map layout; an invalid id selects none. */
  peek: optionalUuid,
  /** Only loads given to this carrier; an invalid id drops the filter. */
  carrierId: optionalUuid,
  /** Only this customer's loads; an invalid id drops the filter. */
  customerId: optionalUuid,
  /** Only loads run by this driver of the organization's own; an invalid id drops the filter. */
  rosterDriverId: optionalUuid,
  /** Only loads whose next stop is due on this day of the organization's calendar. */
  day: optionalDay,
});

export type DeliveryListSearch = z.infer<typeof deliveryListSearchSchema>;

/** The list's URL state with the default view resolved. */
export type ResolvedDeliveryListSearch = DeliveryListSearch & {
  status: DeliveryListView;
};

/** The state that selects which rows the API returns; not the map's selection. */
export type DeliveryListParams = Pick<
  ResolvedDeliveryListSearch,
  | "page"
  | "pageSize"
  | "search"
  | "status"
  | "sort"
  | "carrierId"
  | "customerId"
  | "rosterDriverId"
  | "day"
>;

/**
 * What selects the trucks on a live map: a list's filters, or only the loads
 * the organization's own drivers run, for the Drivers page.
 */
export type LivePositionsSearch = Pick<
  DeliveryListParams,
  "search" | "status" | "carrierId" | "customerId" | "rosterDriverId" | "day"
> & { ownDriversOnly?: boolean };
