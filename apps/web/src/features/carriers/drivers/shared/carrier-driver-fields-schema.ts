import { z } from "zod";

/** A carrier's address-book entry: the email is how driver requests reach them. */
export const carrierDriverFieldsSchema = z.object({
  name: z.string().trim().min(1, "Enter the driver's name").max(200),
  email: z.email("Enter the driver's email").trim().max(320),
  /** Blank clears the phone on the API. */
  phone: z.string().trim().max(100),
});

export type CarrierDriverFieldsValues = z.input<
  typeof carrierDriverFieldsSchema
>;

export type CarrierDriverFieldsPayload = z.output<
  typeof carrierDriverFieldsSchema
>;

export const emptyCarrierDriverFields: CarrierDriverFieldsValues = {
  name: "",
  email: "",
  phone: "",
};
