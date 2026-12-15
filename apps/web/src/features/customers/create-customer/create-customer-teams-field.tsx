import { useQuery } from "@tanstack/react-query";

import { Checkbox } from "@/components/ui/checkbox";
import { useOrganizationPermission } from "@/features/organizations/organization-permissions";
import { teamsQueries } from "@/features/team/teams/teams.queries";
import { useCustomerAccess } from "@/features/team/teams/use-customer-access";

type TeamChoice = { id: string; name: string };

/**
 * Which teams a new customer may join, and whether one must be chosen:
 * - a member set to Team customers picks among their own teams, and must pick
 *   when on several (their only team is applied without asking);
 * - owners and managers may pick any team, or none;
 * - anyone else may pick among their own teams, or none.
 */
export function useNewCustomerTeamChoices(organizationId: string) {
  const { restricted, teams: ownTeams } = useCustomerAccess(organizationId);
  const canManageTeams = useOrganizationPermission({ team: ["update"] });

  const { data: allTeams } = useQuery({
    ...teamsQueries.list(organizationId),
    enabled: canManageTeams,
  });

  const choices: TeamChoice[] = canManageTeams
    ? (allTeams ?? []).map(({ id, name }) => ({ id, name }))
    : ownTeams;

  const required = restricted && ownTeams.length > 1;

  // One fixed answer (or nothing to pick) needs no question.
  const shown = restricted ? ownTeams.length > 1 : choices.length > 0;

  return { choices, required, shown };
}

type CreateCustomerTeamsFieldProps = {
  choices: TeamChoice[];
  required: boolean;
  selected: string[];
  onChange: (teamIds: string[]) => void;
  error: string | null;
  disabled: boolean;
};

export function CreateCustomerTeamsField({
  choices,
  required,
  selected,
  onChange,
  error,
  disabled,
}: CreateCustomerTeamsFieldProps) {
  function toggle(teamId: string, checked: boolean) {
    onChange(
      checked
        ? [...selected, teamId]
        : selected.filter((selectedId) => selectedId !== teamId)
    );
  }

  return (
    <fieldset className="grid gap-2" disabled={disabled}>
      <legend className="text-sm font-medium">
        Teams{required ? "" : " (optional)"}
      </legend>
      <p className="text-muted-foreground text-xs">
        {required
          ? "Choose at least one of your teams. You see only your teams' customers."
          : "Members set to Team customers see this customer only through its teams."}
      </p>
      <ul className="divide-y rounded-lg border">
        {choices.map((team) => {
          const id = `new-customer-team-${team.id}`;

          return (
            <li className="flex items-center gap-3 px-3 py-2" key={team.id}>
              <Checkbox
                checked={selected.includes(team.id)}
                id={id}
                onCheckedChange={(checked) => toggle(team.id, checked)}
              />
              <label className="flex-1 text-sm" htmlFor={id}>
                {team.name}
              </label>
            </li>
          );
        })}
      </ul>
      {error ? (
        <p className="text-destructive text-xs" role="alert">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}
