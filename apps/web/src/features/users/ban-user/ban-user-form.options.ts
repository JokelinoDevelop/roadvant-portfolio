import { formOptions, revalidateLogic } from "@tanstack/react-form";
import { z } from "zod";

const DAY_SECONDS = 24 * 60 * 60;

export const banDurations = ["permanent", "1d", "7d", "30d"] as const;

export type BanDuration = (typeof banDurations)[number];

// Better Auth's `banExpiresIn` is a number of seconds; `undefined` = permanent.
export const banDurationSeconds: Record<BanDuration, number | undefined> = {
  "1d": DAY_SECONDS,
  "30d": 30 * DAY_SECONDS,
  "7d": 7 * DAY_SECONDS,
  permanent: undefined,
};

export const banDurationItems = [
  { label: "Permanent", value: "permanent" },
  { label: "1 day", value: "1d" },
  { label: "7 days", value: "7d" },
  { label: "30 days", value: "30d" },
] as const satisfies { label: string; value: BanDuration }[];

export const banUserSchema = z.object({
  duration: z.enum(banDurations),
  reason: z.string().trim().max(500, "Reason must be at most 500 characters"),
});

type BanUserValues = z.infer<typeof banUserSchema>;

const defaultValues: BanUserValues = {
  duration: "permanent",
  reason: "",
};

export const banUserFormOptions = formOptions({
  defaultValues,
  validationLogic: revalidateLogic({
    mode: "submit",
    modeAfterSubmission: "change",
  }),
  validators: {
    onDynamic: banUserSchema,
  },
});
