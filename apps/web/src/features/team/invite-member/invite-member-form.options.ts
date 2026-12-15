import { INVITATION_ROLES } from "@roadvant/shared/organization-permissions";
import type { InvitationRole } from "@roadvant/shared/organization-permissions";
import { CUSTOMER_ACCESS_LEVELS } from "@roadvant/shared/teams";
import type { CustomerAccess } from "@roadvant/shared/teams";
import { formOptions, revalidateLogic } from "@tanstack/react-form";
import { z } from "zod";

export const inviteMemberSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .pipe(z.email("Enter a valid email address")),
  role: z.enum(INVITATION_ROLES, { error: "Choose a role" }),
  customerAccess: z.enum(CUSTOMER_ACCESS_LEVELS),
  teamIds: z.array(z.string()),
});

export type InviteMemberValues = z.output<typeof inviteMemberSchema>;

/** The draft: no role is chosen until the inviter picks one. */
export type InviteMemberDraft = {
  email: string;
  role: InvitationRole | "";
  customerAccess: CustomerAccess;
  teamIds: string[];
};

/**
 * A new draft. Access starts at Team customers when the organization uses
 * teams and at All customers when it does not, matching the API's default.
 */
export function inviteMemberFormOptions(usesTeams: boolean) {
  const defaultValues: InviteMemberDraft = {
    email: "",
    role: "",
    customerAccess: usesTeams ? "teams" : "all",
    teamIds: [],
  };

  return formOptions({
    defaultValues,
    validationLogic: revalidateLogic({
      mode: "submit",
      modeAfterSubmission: "change",
    }),
    validators: {
      onDynamic: inviteMemberSchema,
    },
  });
}
