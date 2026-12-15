import { MAX_EQUIPMENT_NUMBER_LENGTH } from "@roadvant/shared/carriers";
import { z } from "zod";

const HOME_BASE_FIELDS = [
  "homeStreet",
  "homeCity",
  "homeRegion",
  "homePostalCode",
] as const;

const fieldsSchema = z.object({
  name: z.string().trim().min(1, "Enter the driver's name").max(200),
  email: z
    .string()
    .trim()
    .pipe(z.email("Enter the email the driver signs in to the app with")),
  phone: z.string().trim().max(100),
  truckNumber: z.string().trim().max(MAX_EQUIPMENT_NUMBER_LENGTH),
  trailerNumber: z.string().trim().max(MAX_EQUIPMENT_NUMBER_LENGTH),
  notes: z.string().trim().max(5000),
  homeStreet: z.string().trim().max(300),
  homeCity: z.string().trim().max(100),
  homeRegion: z.string().trim().max(100),
  homePostalCode: z.string().trim().max(30),
  homeCountry: z.string().trim().max(100),
});

type Fields = z.output<typeof fieldsSchema>;

/** A home base is saved once any address field is filled; country alone has a default. */
function hasHomeBase(fields: Fields) {
  return HOME_BASE_FIELDS.some((key) => fields[key] !== "");
}

/**
 * The roster driver form. Blank text clears a field on the API, so the
 * payload keeps empty strings rather than omitting them. The home base is
 * optional, but a filled one needs its city, region and country.
 */
export const rosterDriverFieldsSchema = fieldsSchema
  .superRefine((fields, ctx) => {
    if (!hasHomeBase(fields)) {
      return;
    }

    const required = [
      ["homeCity", "Enter the city"],
      ["homeRegion", "Enter the state or region"],
      ["homeCountry", "Enter the country"],
    ] as const;

    for (const [key, message] of required) {
      if (fields[key] === "") {
        ctx.addIssue({ code: "custom", path: [key], message });
      }
    }
  })
  .transform(
    ({
      homeStreet,
      homeCity,
      homeRegion,
      homePostalCode,
      homeCountry,
      ...profile
    }) => ({
      ...profile,
      homeBase: hasHomeBase({
        ...profile,
        homeStreet,
        homeCity,
        homeRegion,
        homePostalCode,
        homeCountry,
      })
        ? {
            street: homeStreet,
            city: homeCity,
            region: homeRegion,
            postalCode: homePostalCode,
            country: homeCountry,
          }
        : null,
    })
  );

/** What the form edits: every field as typed. */
export type RosterDriverFieldsValues = z.input<typeof rosterDriverFieldsSchema>;

/** What the API receives. */
export type RosterDriverFieldsPayload = z.output<
  typeof rosterDriverFieldsSchema
>;

export const emptyRosterDriverFields: RosterDriverFieldsValues = {
  name: "",
  email: "",
  phone: "",
  truckNumber: "",
  trailerNumber: "",
  notes: "",
  homeStreet: "",
  homeCity: "",
  homeRegion: "",
  homePostalCode: "",
  homeCountry: "US",
};
