import {
  CUSTOMER_ACCESS_LEVELS,
  customerAccessDetails,
} from "@roadvant/shared/teams";
import type { CustomerAccess } from "@roadvant/shared/teams";
import { TriangleAlert } from "lucide-react";
import { useId, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { RadioGroup } from "@/components/ui/radio-group";

import type { TeamMember } from "../team.types";
import { useChangeMemberAccess } from "./change-member-access.mutation";
import { CustomerAccessOption } from "./customer-access-option";
import { MemberSummary } from "./member-summary";

type ChangeMemberAccessDialogProps = {
  member: TeamMember;
  onOpenChange: (open: boolean) => void;
  open: boolean;
};

export function ChangeMemberAccessDialog({
  member,
  onOpenChange,
  open,
}: ChangeMemberAccessDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <ChangeMemberAccessForm
          key={member.id}
          member={member}
          onDone={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  );
}

type ChangeMemberAccessFormProps = {
  member: TeamMember;
  onDone: () => void;
};

function ChangeMemberAccessForm({
  member,
  onDone,
}: ChangeMemberAccessFormProps) {
  const { mutate, isPending } = useChangeMemberAccess(member.organizationId);

  const [selected, setSelected] = useState<CustomerAccess>(
    member.customerAccess
  );

  const radioGroupName = useId();

  const firstName = member.user?.name?.trim().split(/\s+/u)[0] || undefined;

  const title = firstName
    ? `Change ${firstName}’s customer access`
    : "Change customer access";

  const hasChanged = selected !== member.customerAccess;

  const leavesThemWithNothing =
    selected === "teams" && member.teams.length === 0;

  function handleSave() {
    if (!hasChanged || isPending) {
      return;
    }

    mutate({ userId: member.userId, access: selected }, { onSuccess: onDone });
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>
          Decides which customers and loads they see. Their role still decides
          what they can do with them.
        </DialogDescription>
      </DialogHeader>

      {member.user ? (
        <MemberSummary
          trailing={
            <Badge variant="outline-muted">
              {customerAccessDetails[member.customerAccess].label}
            </Badge>
          }
          user={member.user}
        />
      ) : null}

      <RadioGroup
        aria-label="Customer access"
        disabled={isPending}
        name={radioGroupName}
        onValueChange={(value) => {
          const access = CUSTOMER_ACCESS_LEVELS.find(
            (level) => level === value
          );

          if (access) {
            setSelected(access);
          }
        }}
        value={selected}
        variant="list"
      >
        {CUSTOMER_ACCESS_LEVELS.map((access) => (
          <CustomerAccessOption
            access={access}
            current={member.customerAccess === access}
            id={`${radioGroupName}-${access}`}
            key={access}
            selected={selected === access}
          />
        ))}
      </RadioGroup>

      {leavesThemWithNothing && hasChanged ? (
        <p className="bg-warning-soft text-warning-text flex gap-2 rounded-lg px-3 py-2.5 text-xs leading-relaxed">
          <TriangleAlert
            aria-hidden="true"
            className="mt-px size-3.5 shrink-0"
          />
          {firstName ? `${firstName} is` : "They are"} on no team, so they will
          see no customers until you add them to one.
        </p>
      ) : null}

      <DialogFooter>
        <DialogClose
          render={
            <Button type="button" variant="outline">
              Cancel
            </Button>
          }
        />
        <Button
          disabled={!hasChanged || isPending}
          onClick={handleSave}
          type="button"
        >
          Save changes
        </Button>
      </DialogFooter>
    </>
  );
}
