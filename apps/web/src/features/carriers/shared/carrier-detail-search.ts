// oxlint-disable promise/prefer-await-to-then -- These are Zod fallback schemas, not promises.
import { z } from "zod";

export const carrierDetailSearchSchema = z.object({
  /** Whether the drivers list includes archived address-book entries. */
  archivedDrivers: z.boolean().default(false).catch(false),
});

export type CarrierDetailSearch = z.infer<typeof carrierDetailSearchSchema>;
