import {
  DELIVERY_DOCUMENT_KINDS,
  MAX_DELIVERY_DOCUMENT_NAME_LENGTH,
} from "@roadvant/shared/delivery-documents";
import { formOptions, revalidateLogic } from "@tanstack/react-form";
import { z } from "zod";

export const editDocumentFieldsSchema = z.object({
  displayName: z
    .string()
    .trim()
    .min(1, "Enter a name")
    .max(
      MAX_DELIVERY_DOCUMENT_NAME_LENGTH,
      `Keep the name under ${MAX_DELIVERY_DOCUMENT_NAME_LENGTH} characters`
    ),
  kind: z.enum(DELIVERY_DOCUMENT_KINDS),
});

export type EditDocumentValues = z.infer<typeof editDocumentFieldsSchema>;

const defaultValues: EditDocumentValues = { displayName: "", kind: "other" };

export const editDocumentFormOptions = formOptions({
  defaultValues,
  validationLogic: revalidateLogic({
    mode: "submit",
    modeAfterSubmission: "change",
  }),
  validators: { onDynamic: editDocumentFieldsSchema },
});
