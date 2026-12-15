import { Search } from "lucide-react";
import { useId, useState } from "react";
import type { ReactNode } from "react";

import { AppButton } from "@/components/app/app-button";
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
} from "@/components/ui/dialog";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group";
import { Skeleton } from "@/components/ui/skeleton";

export type TeamPickerOption = {
  id: string;
  name: string;
  /** Under the name: an email, or the teams a customer is already on. */
  detail?: string;
  /** Before the name: the person's avatar, or a company's mark. */
  lead: ReactNode;
  /** On the right: a role. */
  note?: string;
  /** Already on the team: listed so a search finds it, but not pickable. */
  onTeam: boolean;
};

type TeamPickerDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  searchPlaceholder: string;
  /** "member" or "customer", for the button and the empty lines. */
  noun: string;
  /** What the button does with them: members are added, customers assigned. */
  verb: "Add" | "Assign";
  /** The page matching the search; undefined while it loads. */
  options: TeamPickerOption[] | undefined;
  /** More match than `options` holds, so the list asks for a narrower search. */
  total: number | undefined;
  error: { message: string; onRetry: () => void } | null;
  search: string;
  onSearchChange: (search: string) => void;
  /** While the chosen ones are being added. */
  pending: boolean;
  onAdd: (picked: TeamPickerOption[]) => void;
};

/**
 * Picks several people or customers to put on a team: search, tick, add.
 * The caller searches on the server and adds what was picked.
 */
export function TeamPickerDialog({
  open,
  onOpenChange,
  title,
  description,
  ...picker
}: TeamPickerDialogProps) {
  return (
    <Dialog
      onOpenChange={(next) => {
        if (next || !picker.pending) {
          onOpenChange(next);
        }
      }}
      open={open}
    >
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {/* Inside the content, so each opening starts with nothing picked. */}
        <TeamPicker {...picker} />
      </DialogContent>
    </Dialog>
  );
}

type TeamPickerProps = Omit<
  TeamPickerDialogProps,
  "open" | "onOpenChange" | "title" | "description"
>;

function TeamPicker({
  searchPlaceholder,
  noun,
  verb,
  options,
  total,
  error,
  search,
  onSearchChange,
  pending,
  onAdd,
}: TeamPickerProps) {
  const listId = useId();

  // Kept whole, not as ids: a pick outlives the search that found it.
  const [picked, setPicked] = useState<TeamPickerOption[]>([]);
  const pickedIds = new Set(picked.map((option) => option.id));

  function toggle(option: TeamPickerOption, checked: boolean) {
    setPicked((previous) =>
      checked
        ? [...previous, option]
        : previous.filter((item) => item.id !== option.id)
    );
  }

  const hidden =
    options && total !== undefined ? Math.max(0, total - options.length) : 0;

  return (
    <>
      <InputGroup>
        <InputGroupAddon>
          <Search aria-hidden="true" className="text-muted-foreground size-4" />
        </InputGroupAddon>
        <InputGroupInput
          aria-controls={listId}
          aria-label={searchPlaceholder.replace(/…$/u, "")}
          autoFocus
          className="[&::-webkit-search-cancel-button]:appearance-none"
          onChange={(event) => onSearchChange(event.target.value)}
          placeholder={searchPlaceholder}
          type="search"
          value={search}
        />
      </InputGroup>

      <div
        className="-mx-2 max-h-[min(22rem,50dvh)] min-h-40 overflow-y-auto"
        id={listId}
      >
        {error ? (
          <div className="grid justify-items-start gap-2 px-2 py-6 text-sm">
            <p className="text-destructive-text">{error.message}</p>
            <Button onClick={() => error.onRetry()} size="sm" variant="outline">
              Try again
            </Button>
          </div>
        ) : null}
        {!error && options === undefined ? (
          <div className="grid gap-3 px-2 py-2">
            <Skeleton className="h-9" />
            <Skeleton className="h-9" />
            <Skeleton className="h-9" />
          </div>
        ) : null}
        {!error && options?.length === 0 ? (
          <p className="text-muted-foreground px-2 py-6 text-center text-sm">
            {search.trim()
              ? `No ${noun} matches “${search.trim()}”.`
              : `There is no ${noun} to choose yet.`}
          </p>
        ) : null}
        {!error && options && options.length > 0 ? (
          <ul>
            {options.map((option) => {
              const checkboxId = `${listId}-${option.id}`;

              return (
                <li key={option.id}>
                  <label
                    className="hover:bg-wash flex cursor-pointer items-center gap-3 rounded-lg px-2 py-2 has-disabled:cursor-default has-disabled:opacity-55 has-disabled:hover:bg-transparent"
                    htmlFor={checkboxId}
                  >
                    <Checkbox
                      checked={option.onTeam || pickedIds.has(option.id)}
                      disabled={option.onTeam || pending}
                      id={checkboxId}
                      onCheckedChange={(checked) => toggle(option, checked)}
                    />
                    {option.lead}
                    <span className="grid min-w-0 flex-1 leading-tight">
                      <span className="truncate text-sm font-medium">
                        {option.name}
                      </span>
                      {option.detail ? (
                        <span className="text-muted-foreground text-meta truncate">
                          {option.detail}
                        </span>
                      ) : null}
                    </span>
                    <span className="text-muted-foreground text-meta shrink-0">
                      {option.onTeam ? "On this team" : option.note}
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        ) : null}
        {hidden > 0 ? (
          <p className="text-muted-foreground text-meta px-2 pt-2 pb-1">
            {hidden} more not shown. Search to narrow the list.
          </p>
        ) : null}
      </div>

      <DialogFooter>
        <DialogClose
          render={
            <Button disabled={pending} type="button" variant="outline">
              Cancel
            </Button>
          }
        />
        <AppButton
          disabled={picked.length === 0}
          isLoading={pending}
          onClick={() => onAdd(picked)}
          type="button"
        >
          {picked.length > 1
            ? `${verb} ${picked.length} ${noun}s`
            : `${verb} ${noun}`}
        </AppButton>
      </DialogFooter>
    </>
  );
}
