import { formOptions, revalidateLogic } from "@tanstack/react-form";
import { z } from "zod";

import { hasLocalTime } from "../stops/progress/stop-progress-form.options";
import { stopLocalDateTimeToUtcTimestamp } from "../stops/stop-time";

/** The API's limit on one notice; more is a mailing list, not a heads-up. */
export const MAX_NOTICE_RECIPIENTS = 5;

/** "a@x.com, b@y.com" as the distinct, trimmed addresses. */
export function splitRecipients(value: string) {
  return [
    ...new Set(
      value
        .split(/[,;\s]+/u)
        .map((email) => email.trim().toLowerCase())
        .filter(Boolean)
    ),
  ];
}

const notifyCustomerFieldsSchema = z.object({
  recipients: z
    .string()
    .refine((value) => splitRecipients(value).length > 0, {
      message: "Add at least one email address",
    })
    .refine((value) => splitRecipients(value).length <= MAX_NOTICE_RECIPIENTS, {
      message: `Send to at most ${MAX_NOTICE_RECIPIENTS} addresses at once`,
    })
    .refine(
      (value) =>
        splitRecipients(value).every(
          (email) => z.email().safeParse(email).success
        ),
      { message: "Check the addresses: separate them with commas" }
    ),
  /** The dispatcher's own estimate, on the stop's clock: "2026-09-24T09:20". */
  expectedArrival: z.string(),
  message: z.string().trim().max(500, "Keep the note under 500 characters"),
  includeTrackingLink: z.boolean(),
});

export type NotifyCustomerValues = z.infer<typeof notifyCustomerFieldsSchema>;

/**
 * The typed estimate as an instant; null while it has no time, names a time
 * the stop's clock skips or repeats, or is not ahead of `now`.
 */
export function expectedArrivalInstant(
  value: string,
  timeZone: string,
  now: number
) {
  if (!hasLocalTime(value)) {
    return null;
  }

  try {
    const instant = stopLocalDateTimeToUtcTimestamp(value, timeZone);

    return Date.parse(instant) > now ? instant : null;
  } catch {
    return null;
  }
}

/**
 * The notice form. `typedFor` is the stop's time zone when the truck is not
 * reporting and the dispatcher must say when to expect it; null while the
 * live estimate speaks for itself.
 */
export function createNotifyCustomerFormOptions(
  defaultValues: NotifyCustomerValues,
  typedFor: string | null
) {
  const schema = notifyCustomerFieldsSchema.superRefine(
    ({ expectedArrival }, context) => {
      if (typedFor === null) {
        return;
      }

      if (!hasLocalTime(expectedArrival)) {
        context.addIssue({
          code: "custom",
          message: "Say when you expect the truck",
          path: ["expectedArrival"],
        });
      } else if (
        expectedArrivalInstant(expectedArrival, typedFor, Date.now()) === null
      ) {
        context.addIssue({
          code: "custom",
          message: "Pick a time that is still ahead",
          path: ["expectedArrival"],
        });
      }
    }
  );

  return formOptions({
    defaultValues,
    validationLogic: revalidateLogic({
      mode: "submit",
      modeAfterSubmission: "change",
    }),
    validators: { onDynamic: schema },
  });
}
