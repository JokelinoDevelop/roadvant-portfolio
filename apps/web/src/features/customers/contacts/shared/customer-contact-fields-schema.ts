import { z } from "zod";

import type { CustomerContact } from "../../customers.types";

export const customerContactRoleLabels: Record<
  CustomerContact["role"],
  string
> = {
  shipping: "Shipping",
  receiving: "Receiving",
  billing: "Billing",
  other: "Other",
};

export const CUSTOMER_CONTACT_ROLES = Object.entries(
  customerContactRoleLabels
).map(([value, label]) => ({ value, label }));

/** A person at the customer; the email is unique per customer. */
export const customerContactFieldsSchema = z.object({
  name: z.string().trim().min(1, "Enter the contact's name").max(200),
  email: z.email("Enter the contact's email").trim().max(320),
  /** Blank clears the field on the API. */
  phone: z.string().trim().max(100),
  role: z.enum(["shipping", "receiving", "billing", "other"]),
  notes: z.string().trim().max(2000),
});

export type CustomerContactFieldsValues = z.input<
  typeof customerContactFieldsSchema
>;

export type CustomerContactFieldsPayload = z.output<
  typeof customerContactFieldsSchema
>;

export const emptyCustomerContactFields: CustomerContactFieldsValues = {
  name: "",
  email: "",
  phone: "",
  role: "shipping",
  notes: "",
};

export function customerContactFieldsFrom(
  contact: CustomerContact
): CustomerContactFieldsValues {
  return {
    name: contact.name,
    email: contact.email,
    phone: contact.phone ?? "",
    role: contact.role,
    notes: contact.notes ?? "",
  };
}
