import { createDeliveryFormSchema } from "./create-delivery-form.options";
import type { CreateDeliveryValues } from "./create-delivery-form.options";

/** Format problems by field path (`rate`, `stops.1.timeZone`), and whether there are none. */
export function formIssues(values: CreateDeliveryValues) {
  const parsed = createDeliveryFormSchema.safeParse(values);
  const messages = new Map<string, string>();

  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const key = issue.path.join(".");

      if (!messages.has(key)) {
        messages.set(key, issue.message);
      }
    }
  }

  return { valid: parsed.success, messages };
}
