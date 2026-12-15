import { formOptions, revalidateLogic } from "@tanstack/react-form";
import { z } from "zod";

export const createOwnOrganizationSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Enter your company name.")
    .max(100, "Name must be at most 100 characters."),
  timeZone: z.string().min(1, "Choose a time zone."),
});

export type CreateOwnOrganizationValues = z.infer<
  typeof createOwnOrganizationSchema
>;

// The zone starts empty: the server cannot know the browser's, so the form
// fills it in after hydration.
const defaultValues: CreateOwnOrganizationValues = { name: "", timeZone: "" };

export const createOwnOrganizationFormOptions = formOptions({
  defaultValues,
  validationLogic: revalidateLogic({
    mode: "submit",
    modeAfterSubmission: "change",
  }),
  validators: { onDynamic: createOwnOrganizationSchema },
});
