import { createZodDto } from "nestjs-zod";
import { z } from "zod";

import { ORGANIZATION_ROLES } from "@/auth/organization.permissions";
import { isoDateTimeSchema } from "@/common/schemas/date.schema";

export const FindLoggedInUserOrganizationsResponse = z.array(
  z.object({
    id: z.string(),
    logo: z.string().nullable(),
    name: z.string(),
    slug: z.string(),
    role: z.enum(ORGANIZATION_ROLES),
    /** IANA zone that defines "today" for this organization's dispatch views. */
    timeZone: z.string(),
    /** Arrivals and departures are recorded from geofence visits. */
    autoStopProgressEnabled: z.boolean(),
    /** Shipper tracking-link recipients get an approach email. */
    approachEmailsEnabled: z.boolean(),
    /** A customer's contacts are emailed when a load runs late for their stop. */
    delayEmailsEnabled: z.boolean(),
    /** Who a customer calls or writes about a shipment. */
    contactPhone: z.string().nullable(),
    contactEmail: z.string().nullable(),
    /** When the organization is erased; null unless deletion is scheduled. */
    deletionScheduledFor: isoDateTimeSchema.nullable(),
  })
);

export class FindLoggedInUserOrganizationsResponseDto extends createZodDto(
  FindLoggedInUserOrganizationsResponse
) {}
