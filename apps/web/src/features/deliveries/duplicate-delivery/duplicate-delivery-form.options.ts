import { formOptions, revalidateLogic } from "@tanstack/react-form";
import { z } from "zod";

export const duplicateDeliveryFieldsSchema = z.object({
  loadNumber: z.string().trim().min(1, "Enter a load number").max(100),
});

export type DuplicateDeliveryValues = z.infer<
  typeof duplicateDeliveryFieldsSchema
>;

const defaultValues: DuplicateDeliveryValues = { loadNumber: "" };

export const duplicateDeliveryFormOptions = formOptions({
  defaultValues,
  validationLogic: revalidateLogic({
    mode: "submit",
    modeAfterSubmission: "change",
  }),
  validators: { onDynamic: duplicateDeliveryFieldsSchema },
});
