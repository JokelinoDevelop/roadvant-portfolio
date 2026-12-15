import { createZodDto } from "nestjs-zod";
import { z } from "zod";

export const addressSearchQuerySchema = z.object({
  /** A place, street or city as typed; shorter text matches too much to look up. */
  query: z.string().trim().min(3).max(200),
});

export class AddressSearchQueryDto extends createZodDto(
  addressSearchQuerySchema
) {}

/**
 * - `ok`: the geocoder answered (results may be empty).
 * - `disabled`: geocoding is turned off; addresses are typed by hand.
 * - `unavailable`: the geocoder is busy or failed; try again shortly.
 */
export const ADDRESS_SEARCH_STATUSES = [
  "ok",
  "disabled",
  "unavailable",
] as const;

const addressSearchResultSchema = z.object({
  /** What the place is called, else its street or city. */
  name: z.string(),
  street: z.string().nullable(),
  city: z.string().nullable(),
  region: z.string().nullable(),
  postalCode: z.string().nullable(),
  country: z.string().nullable(),
  /** The IANA zone at the place, so appointments there are local to it. */
  timeZone: z.string(),
  latitude: z.number(),
  longitude: z.number(),
});

const addressSearchResponseSchema = z.object({
  status: z.enum(ADDRESS_SEARCH_STATUSES),
  results: z.array(addressSearchResultSchema),
});

export class AddressSearchResponseDto extends createZodDto(
  addressSearchResponseSchema
) {}

export type AddressSearchResponseInput = z.input<
  typeof addressSearchResponseSchema
>;

export type AddressSearchResult = z.input<typeof addressSearchResultSchema>;
