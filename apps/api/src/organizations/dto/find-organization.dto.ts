import { createZodDto } from "nestjs-zod";
import { z } from "zod";

import { ORGANIZATION_ROLES } from "@/auth/organization.permissions";
import { isoDateTimeSchema } from "@/common/schemas/date.schema";

const organizationMemberSchema = z.object({
  email: z.email(),
  /** The member's user id. */
  id: z.uuid(),
  image: z.string().nullable(),
  joinedAt: isoDateTimeSchema,
  lastActiveAt: isoDateTimeSchema.nullable(),
  name: z.string(),
  role: z.enum(ORGANIZATION_ROLES),
});

/** `GET /organizations/:id`: one organization as the platform admin sees it. */
export const organizationDetailSchema = z.object({
  /** Deliveries waiting for a driver or under way. */
  activeDeliveryCount: z.number().int().nonnegative(),
  /** Carriers not archived. */
  carrierCount: z.number().int().nonnegative(),
  completedDeliveriesLast30Days: z.number().int().nonnegative(),
  createdAt: isoDateTimeSchema,
  /** Customers not archived. */
  customerCount: z.number().int().nonnegative(),
  /** Set while an owner's deletion request is pending. */
  deletionScheduledFor: isoDateTimeSchema.nullable(),
  /** Roster drivers not archived. */
  driverCount: z.number().int().nonnegative(),
  id: z.uuid(),
  /** The most recent activity of any member; null if none has signed in. */
  lastActiveAt: isoDateTimeSchema.nullable(),
  logo: z.string().nullable(),
  memberCount: z.number().int().nonnegative(),
  /** The owner first, then by name. */
  members: z.array(organizationMemberSchema),
  name: z.string(),
  owner: z
    .object({
      email: z.email(),
      id: z.uuid(),
      name: z.string(),
    })
    .nullable(),
  slug: z.string(),
  timeZone: z.string(),
});

export class OrganizationDetailResponseDto extends createZodDto(
  organizationDetailSchema
) {}

/** The handler's return type: the response before serialization. */
export type IOrganizationDetailResponseInput = z.input<
  typeof organizationDetailSchema
>;
