import { MAX_TEAM_NAME_LENGTH } from "@roadvant/shared/teams";
import { formOptions, revalidateLogic } from "@tanstack/react-form";
import { z } from "zod";

export const teamNameSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Enter a team name")
    .max(
      MAX_TEAM_NAME_LENGTH,
      `Use at most ${MAX_TEAM_NAME_LENGTH} characters`
    ),
});

export type TeamNameValues = z.output<typeof teamNameSchema>;

/** The name form for creating a team (empty) or renaming one (its name). */
export function teamNameFormOptions(name: string) {
  return formOptions({
    defaultValues: { name },
    validationLogic: revalidateLogic({
      mode: "submit",
      modeAfterSubmission: "change",
    }),
    validators: {
      onDynamic: teamNameSchema,
    },
  });
}
