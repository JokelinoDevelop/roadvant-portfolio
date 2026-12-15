import { createZodDto } from "nestjs-zod";
import { z } from "zod";

import { isoDateTimeSchema } from "@/common/schemas/date.schema";
import { customerContactRole } from "@/core/database/schemas";

import { optionalText, requiredText } from "../../dto/customer-fields";

/** Lowercased so one person has one entry per customer. */
const contactEmail = z.string().trim().toLowerCase().max(320).pipe(z.email());

const contactRole = z.enum(customerContactRole.enumValues);

export const createCustomerContactSchema = z.strictObject({
  name: requiredText(200),
  email: contactEmail,
  phone: optionalText(100),
  role: contactRole,
  notes: optionalText(2000),
});

export class CreateCustomerContactDto extends createZodDto(
  createCustomerContactSchema
) {}

export type CreateCustomerContactInput = z.infer<
  typeof createCustomerContactSchema
>;

export const updateCustomerContactSchema = z
  .strictObject({
    name: requiredText(200).optional(),
    email: contactEmail.optional(),
    phone: optionalText(100),
    role: contactRole.optional(),
    notes: optionalText(2000),
  })
  .refine(
    (value) => Object.values(value).some((field) => field !== undefined),
    "At least one contact field must be provided"
  );

export class UpdateCustomerContactDto extends createZodDto(
  updateCustomerContactSchema
) {}

export type UpdateCustomerContactInput = z.infer<
  typeof updateCustomerContactSchema
>;

export const customerContactListQuerySchema = z.object({
  /** Include archived contacts after the current ones. */
  includeArchived: z.stringbool().default(false),
});

export class CustomerContactListQueryDto extends createZodDto(
  customerContactListQuerySchema
) {}

const customerContactSchema = z.object({
  id: z.uuid(),
  customerId: z.uuid(),
  name: z.string(),
  email: z.email(),
  phone: z.string().nullable(),
  role: contactRole,
  notes: z.string().nullable(),
  archivedAt: isoDateTimeSchema.nullable(),
  createdAt: isoDateTimeSchema,
  updatedAt: isoDateTimeSchema,
});

export class CustomerContactResponseDto extends createZodDto(
  customerContactSchema
) {}

export type CustomerContactResponseInput = z.input<
  typeof customerContactSchema
>;

const customerContactListResponseSchema = z.object({
  data: z.array(customerContactSchema),
});

export class CustomerContactListResponseDto extends createZodDto(
  customerContactListResponseSchema
) {}

export type CustomerContactListResponseInput = z.input<
  typeof customerContactListResponseSchema
>;
