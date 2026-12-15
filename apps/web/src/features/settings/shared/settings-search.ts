import { z } from "zod";

export const settingsSections = [
  "organization",
  "detention",
  "notifications",
  "profile",
] as const;

export type SettingsSection = (typeof settingsSections)[number];

const settingsSectionSchema = z.enum(settingsSections);

export const settingsSearchSchema = z.object({
  /** The section shown; absent means the first one the user has. */
  section: z.preprocess((value) => {
    // Security became part of the profile; old links still land there.
    const section = value === "security" ? "profile" : value;

    return settingsSectionSchema.safeParse(section).success
      ? section
      : undefined;
  }, settingsSectionSchema.optional()),
});
