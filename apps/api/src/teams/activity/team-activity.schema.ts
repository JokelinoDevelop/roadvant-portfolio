import { CUSTOMER_ACCESS_LEVELS } from "@roadvant/shared/teams";
import { z } from "zod";

/**
 * Each event carries the names it needs, so it still reads after the team,
 * member or customer it names is gone.
 */
const teamRef = { teamId: z.uuid(), teamName: z.string() };

const memberRef = { userId: z.uuid(), memberName: z.string() };

const customerRef = { customerId: z.uuid(), customerName: z.string() };

export const teamActivityDetailsSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("team_created"), ...teamRef }),
  z.strictObject({
    kind: z.literal("team_renamed"),
    ...teamRef,
    previousName: z.string(),
  }),
  z.strictObject({ kind: z.literal("team_deleted"), ...teamRef }),
  z.strictObject({ kind: z.literal("member_added"), ...teamRef, ...memberRef }),
  z.strictObject({
    kind: z.literal("member_removed"),
    ...teamRef,
    ...memberRef,
  }),
  z.strictObject({
    kind: z.literal("customer_assigned"),
    ...teamRef,
    ...customerRef,
  }),
  z.strictObject({
    kind: z.literal("customer_unassigned"),
    ...teamRef,
    ...customerRef,
  }),
  z.strictObject({
    kind: z.literal("member_access_changed"),
    ...memberRef,
    from: z.enum(CUSTOMER_ACCESS_LEVELS),
    to: z.enum(CUSTOMER_ACCESS_LEVELS),
  }),
]);

export type TeamActivityDetails = z.infer<typeof teamActivityDetailsSchema>;
