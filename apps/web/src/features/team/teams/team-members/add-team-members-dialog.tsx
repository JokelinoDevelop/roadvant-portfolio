import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { getInitials } from "@/utils/get-initials";

import { teamMemberRoleLabels } from "../../members/team-member-role";
import { teamQueries } from "../../team.queries";
import { TeamPickerDialog } from "../shared/team-picker-dialog";
import { useAddTeamMembers } from "./add-team-members.mutation";

type AddTeamMembersDialogProps = {
  organizationId: string;
  team: { id: string; name: string };
  /** Who is on the team already, to show them as taken. */
  memberIds: ReadonlySet<string>;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

/** One page of the search; a longer list asks for a narrower search. */
const PAGE_SIZE = 50;

export function AddTeamMembersDialog({
  organizationId,
  team,
  memberIds,
  open,
  onOpenChange,
}: AddTeamMembersDialogProps) {
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search.trim(), 250);
  const add = useAddTeamMembers(organizationId);

  const { data, error, isError, refetch } = useQuery({
    ...teamQueries.listMembersOfActiveOrg(organizationId, {
      page: 1,
      pageSize: PAGE_SIZE,
      search: debouncedSearch || undefined,
      sortBy: "name",
    }),
    // The query keeps the last search's rows while the next one loads.
    enabled: open,
  });

  const options = data?.data.flatMap((member) =>
    member.user
      ? [
          {
            id: member.user.id,
            name: member.user.name || member.user.email,
            detail: member.user.email,
            lead: (
              <Avatar>
                <AvatarImage
                  alt={member.user.name}
                  src={member.user.image ?? undefined}
                />
                <AvatarFallback>
                  {getInitials(member.user.name || member.user.email)}
                </AvatarFallback>
              </Avatar>
            ),
            note: teamMemberRoleLabels[member.role],
            onTeam: memberIds.has(member.user.id),
          },
        ]
      : []
  );

  return (
    <TeamPickerDialog
      description="They see this team's customers from their next request."
      error={
        isError
          ? {
              message: error.message,
              onRetry: () => {
                void refetch();
              },
            }
          : null
      }
      noun="member"
      verb="Add"
      onAdd={(picked) =>
        add.mutate(
          {
            teamId: team.id,
            members: picked.map(({ id, name }) => ({ userId: id, name })),
          },
          { onSuccess: () => onOpenChange(false) }
        )
      }
      onOpenChange={(next) => {
        // A fresh search next time; the closing list keeps its rows.
        if (next) {
          setSearch("");
        }

        onOpenChange(next);
      }}
      onSearchChange={setSearch}
      open={open}
      options={options}
      pending={add.isPending}
      search={search}
      searchPlaceholder="Search name or email…"
      title={`Add members to ${team.name}`}
      total={data?.meta.total}
    />
  );
}
