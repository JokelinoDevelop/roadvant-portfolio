import { z } from "zod";

const PAGE_SIZE_MIN = 1;
const PAGE_SIZE_MAX = 100;
const PAGE_SIZE_DEFAULT = 10;

const SORT_DIRECTIONS = ["asc", "desc"] as const;

/**
 * Inbound list-query params, shared by every paginated endpoint. Feature query
 * DTOs `.extend(...)` this with their own `search` / `sortBy` / filters.
 * Coerced because query strings arrive as text.
 */
export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce
    .number()
    .int()
    .min(PAGE_SIZE_MIN)
    .max(PAGE_SIZE_MAX)
    .default(PAGE_SIZE_DEFAULT),
  sort: z.enum(SORT_DIRECTIONS).default("asc"),
});

/**
 * Outbound envelope metadata returned alongside a page of data. Distinct from
 * {@link paginationSchema}: that validates the request, this describes the
 * response (and adds the derived `pageCount`).
 */
export const paginationMetaSchema = z.object({
  page: z.number().int().min(1),
  pageCount: z.number().int().min(0),
  pageSize: z.number().int().min(PAGE_SIZE_MIN),
  total: z.number().int().min(0),
});

export type IPaginationMeta = z.infer<typeof paginationMetaSchema>;

/** Wraps an item schema in the standard `{ data, meta }` list envelope. */
export function paginatedResponseSchema<T extends z.ZodType>(item: T) {
  return z.object({
    data: z.array(item),
    meta: paginationMetaSchema,
  });
}

type PaginationInput = {
  page: number;
  pageSize: number;
  total: number;
};

/**
 * Builds the response metadata, deriving `pageCount` from `total`/`pageSize`.
 * An empty result has `pageCount: 0` — there is no first page to point at.
 */
export function buildPaginationMeta({
  page,
  pageSize,
  total,
}: PaginationInput): IPaginationMeta {
  return {
    page,
    pageCount: total === 0 ? 0 : Math.ceil(total / pageSize),
    pageSize,
    total,
  };
}

/**
 * Wraps a page of rows in the `{ data, meta }` envelope. Rows are passed
 * through untouched — the response schema encodes them on the way out.
 */
export function buildPaginatedResponse<T>(
  data: T[],
  pagination: PaginationInput
) {
  return {
    data,
    meta: buildPaginationMeta(pagination),
  };
}
