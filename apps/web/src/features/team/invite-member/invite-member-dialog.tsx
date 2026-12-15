import { ApiError } from "@roadvant/api-client";
import {
  INVITATION_EXPIRES_IN_HOURS,
  INVITATION_ROLES,
  organizationRoleDetails,
} from "@roadvant/shared/organization-permissions";
import type { InvitationRole } from "@roadvant/shared/organization-permissions";
import {
  CUSTOMER_ACCESS_LEVELS,
  customerAccessDetails,
} from "@roadvant/shared/teams";
import type { CustomerAccess } from "@roadvant/shared/teams";
import { useQuery } from "@tanstack/react-query";
import { Mail, Send, UserPlus } from "lucide-react";
import { useId, useState } from "react";
import type { FormEvent, ReactElement } from "react";

import { useAppForm } from "@/components/form/hooks";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

import { customerAccessMeta } from "../members/customer-access-option";
import { roleMeta } from "../members/role-option";
import { teamsQueries } from "../teams/teams.queries";
import {
  inviteMemberFormOptions,
  inviteMemberSchema,
} from "./invite-member-form.options";
import { useInviteMember } from "./invite-member.mutation";
import { InviteOptionSelect } from "./invite-option-select";
import type { InviteOption } from "./invite-option-select";

const roleOptions: InviteOption<InvitationRole>[] = INVITATION_ROLES.map(
  (role) => ({
    value: role,
    label: organizationRoleDetails[role].label,
    description: organizationRoleDetails[role].description,
    icon: roleMeta[role].icon,
    tone: roleMeta[role].tone,
  })
);

const accessOptions: InviteOption<CustomerAccess>[] =
  CUSTOMER_ACCESS_LEVELS.map((access) => ({
    value: access,
    label: customerAccessDetails[access].label,
    description: customerAccessDetails[access].description,
    icon: customerAccessMeta[access].icon,
    tone: customerAccessMeta[access].tone,
  }));

type InviteMemberDialogProps = {
  organizationId: string;
} & (
  | { trigger?: ReactElement; open?: never; onOpenChange?: never }
  /**
   * Opened from a control that sending the invitation removes, such as a
   * setup step: the dialog then lives outside it and outlasts it.
   */
  | { trigger?: never; open: boolean; onOpenChange: (open: boolean) => void }
);

/** "2 days" for 48 hours; hours when they are not whole days. */
function invitationLifetime() {
  const days = INVITATION_EXPIRES_IN_HOURS / 24;

  if (Number.isInteger(days)) {
    return days === 1 ? "1 day" : `${days} days`;
  }

  return `${INVITATION_EXPIRES_IN_HOURS} hours`;
}

export function InviteMemberDialog({
  organizationId,
  trigger,
  open: controlledOpen,
  onOpenChange,
}: InviteMemberDialogProps) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const controlled = controlledOpen !== undefined;
  const open = controlled ? controlledOpen : uncontrolledOpen;
  const setOpen = onOpenChange ?? setUncontrolledOpen;
  const { isPending, mutateAsync } = useInviteMember(organizationId);
  const formId = useId();

  const { data: teams = [] } = useQuery(teamsQueries.list(organizationId));
  const usesTeams = teams.length > 0;

  const form = useAppForm({
    ...inviteMemberFormOptions(usesTeams),
    onSubmit: async ({ value }) => {
      // The form's validator has passed, so the draft parses to a full invitation.
      await mutateAsync(inviteMemberSchema.parse(value));
      setOpen(false);
    },
  });

  return (
    <Dialog onOpenChange={handleOpenChange} open={open}>
      {controlled ? null : (
        <DialogTrigger
          render={
            trigger ?? (
              <Button>
                <UserPlus aria-hidden="true" />
                Invite member
              </Button>
            )
          }
        />
      )}

      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Invite a member</DialogTitle>
          <DialogDescription>
            They get an email with a link to join your organization.
          </DialogDescription>
        </DialogHeader>

        <form className="grid gap-5" onSubmit={handleSubmit}>
          <form.AppField
            name="email"
            children={(field) => (
              <field.TextField
                autoComplete="email"
                autoFocus
                iconLeft={<Mail aria-hidden="true" />}
                label="Email"
                placeholder="name@company.com"
                type="email"
              />
            )}
          />

          <form.Field
            name="role"
            children={(field) => (
              <InviteOptionSelect
                disabled={isPending}
                id={`${formId}-role`}
                label="Role"
                meta={field.state.meta}
                onValueChange={(role) => field.handleChange(role)}
                options={roleOptions}
                placeholder="Select a role"
                value={field.state.value === "" ? null : field.state.value}
              />
            )}
          />

          <form.Subscribe
            selector={(state) => state.values}
            children={(values) =>
              values.role === "manager" ? null : (
                <form.Field
                  name="customerAccess"
                  children={(field) => (
                    <div className="grid gap-1.5">
                      <InviteOptionSelect
                        disabled={isPending}
                        id={`${formId}-access`}
                        label="Customers they can see"
                        meta={field.state.meta}
                        onValueChange={(access) => field.handleChange(access)}
                        options={accessOptions}
                        placeholder="Choose which customers"
                        value={field.state.value}
                      />
                      {field.state.value === "teams" &&
                      values.teamIds.length === 0 ? (
                        <p className="text-warning-text text-meta">
                          They&apos;ll see nothing until added to a team.
                        </p>
                      ) : null}
                    </div>
                  )}
                />
              )
            }
          />

          {usesTeams ? (
            <form.Field
              name="teamIds"
              children={(field) => (
                <fieldset className="grid gap-2">
                  <legend className="text-control mb-2 font-medium">
                    Teams{" "}
                    <span className="text-muted-foreground font-normal">
                      · optional
                    </span>
                  </legend>
                  <ul className="divide-y rounded-lg border">
                    {teams.map((team) => {
                      const id = `invite-team-${team.id}`;
                      const checked = field.state.value.includes(team.id);

                      return (
                        <li
                          className="flex items-center gap-3 px-3 py-2"
                          key={team.id}
                        >
                          <Checkbox
                            checked={checked}
                            disabled={isPending}
                            id={id}
                            onCheckedChange={(next) =>
                              field.handleChange(
                                next
                                  ? [...field.state.value, team.id]
                                  : field.state.value.filter(
                                      (teamId) => teamId !== team.id
                                    )
                              )
                            }
                          />
                          <label className="flex-1 text-sm" htmlFor={id}>
                            {team.name}
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                </fieldset>
              )}
            />
          ) : null}

          <DialogFooter>
            <p className="text-muted-foreground text-meta self-center sm:mr-auto">
              Invitations expire after {invitationLifetime()}.
            </p>
            <DialogClose
              render={
                <Button disabled={isPending} type="button" variant="outline">
                  Cancel
                </Button>
              }
            />
            <form.AppForm>
              <form.SubmitButton>
                <Send aria-hidden="true" />
                Send invitation
              </form.SubmitButton>
            </form.AppForm>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );

  function handleOpenChange(nextOpen: boolean) {
    if (isPending) {
      return;
    }

    // Reset on open — resetting on close would visibly clear the form
    // while the dialog is still animating out.
    if (nextOpen) {
      form.reset();
    }

    setOpen(nextOpen);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    event.stopPropagation();

    try {
      await form.handleSubmit();
    } catch (error) {
      // Mutation toasts own request errors; Form retains the failed draft.
      if (!(error instanceof ApiError)) {
        throw error;
      }
    }
  }
}
