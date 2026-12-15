import { useQuery } from "@tanstack/react-query";
import {
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronsUpDownIcon,
  XIcon,
} from "lucide-react";
import { useId, useState } from "react";
import { useDebouncedCallback } from "use-debounce";

import { useFieldContext } from "@/components/form/contexts";
import { FieldErrors } from "@/components/form/field-errors";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { usersQueries } from "@/features/users/users.queries";
import { getInitials } from "@/utils/get-initials";

import { OrganizationOwnerSearchStatus } from "./organization-owner-search-status";

const DEBOUNCE_MS = 300;
// Twice what the list shows at once: it scrolls, so paging is rarely needed.
const RESULTS_PAGE_SIZE = 8;

export type OrganizationOwnerOption = {
  avatar?: string | null;
  email: string;
  id: string;
  name: string;
};

type OrganizationOwnerFieldProps = {
  defaultOwner?: OrganizationOwnerOption | null;
  description?: string;
  label?: string;
  placeholder?: string;
};

export function OrganizationOwnerField({
  defaultOwner,
  description,
  label,
  placeholder = "Select user",
}: OrganizationOwnerFieldProps) {
  const id = useId();
  const field = useFieldContext<string>();

  const [open, setOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [inputValue, setInputValue] = useState("");

  const [owner, setOwner] = useState<OrganizationOwnerOption | null>(
    defaultOwner ?? null
  );

  const debouncedSetSearch = useDebouncedCallback((value: string) => {
    setSearch(value);
    setPage(1);
  }, DEBOUNCE_MS);

  const usersQuery = useQuery(
    usersQueries.list({
      page,
      pageSize: RESULTS_PAGE_SIZE,
      search: search || undefined,
      sort: "asc",
      sortBy: "name",
    })
  );

  const { data, isFetching } = usersQuery;

  const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid;

  const users: OrganizationOwnerOption[] = (data?.data ?? []).map((user) => ({
    avatar: user.image,
    email: user.email,
    id: user.id,
    name: user.name,
  }));

  const currentPage = data?.meta.page ?? page;
  const totalPages = data?.meta.pageCount ?? 1;

  const canGoPrevious = page > 1 && !isFetching;
  const canGoNext = page < totalPages && !isFetching;

  return (
    <Field aria-invalid={isInvalid}>
      {label ? <FieldLabel htmlFor={id}>{label}</FieldLabel> : null}

      <Popover open={open} onOpenChange={handleOpenChange}>
        <div className="relative">
          <PopoverTrigger
            render={
              <Button
                id={id}
                type="button"
                variant="outline"
                size="lg"
                aria-expanded={open}
                aria-haspopup="listbox"
                aria-invalid={isInvalid}
                className="w-full justify-between"
                onBlur={field.handleBlur}
              >
                {owner ? (
                  <span className="flex min-w-0 items-center gap-2 pr-8">
                    <UserAvatar user={owner} size="sm" />

                    <span className="truncate font-medium">{owner.name}</span>
                  </span>
                ) : (
                  <span className="text-muted-foreground">{placeholder}</span>
                )}

                {owner ? null : (
                  <ChevronsUpDownIcon className="text-muted-foreground size-4 shrink-0" />
                )}
              </Button>
            }
          />

          {owner ? (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Clear owner"
              className="absolute top-0.5 right-0.5 shrink-0"
              onClick={handleClear}
            >
              <XIcon className="size-4" />
            </Button>
          ) : null}
        </div>

        <PopoverContent
          side="bottom"
          align="start"
          sideOffset={4}
          className="w-(--anchor-width)"
        >
          <Command shouldFilter={false}>
            <CommandInput
              value={inputValue}
              placeholder="Search user..."
              onValueChange={handleSearchChange}
            />

            <CommandList className="mt-1 max-h-56">
              <OrganizationOwnerSearchStatus query={usersQuery} />

              <CommandGroup>
                {users.map((user) => (
                  <CommandItem
                    key={user.id}
                    value={user.id}
                    onSelect={() => handleValueChange(user)}
                    className="h-11"
                  >
                    <UserAvatar user={user} />

                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium">
                        {user.name}
                      </div>

                      <div className="text-muted-foreground truncate text-xs">
                        {user.email}
                      </div>
                    </div>

                    {owner?.id === user.id ? (
                      <CheckIcon className="size-4 shrink-0" />
                    ) : null}
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>

            {totalPages > 1 ? (
              <div className="flex h-9 items-center justify-end gap-1 border-t px-2">
                <span className="text-muted-foreground mr-1 text-xs">
                  {currentPage}/{totalPages}
                </span>

                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  disabled={!canGoPrevious}
                  onClick={() => setPage((current) => current - 1)}
                  aria-label="Previous page"
                >
                  <ChevronLeftIcon className="size-4" />
                </Button>

                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  disabled={!canGoNext}
                  onClick={() => setPage((current) => current + 1)}
                  aria-label="Next page"
                >
                  <ChevronRightIcon className="size-4" />
                </Button>
              </div>
            ) : null}
          </Command>
        </PopoverContent>
      </Popover>

      {description ? <FieldDescription>{description}</FieldDescription> : null}

      <FieldErrors meta={field.state.meta} />
    </Field>
  );

  function handleOpenChange(nextOpen: boolean) {
    setOpen(nextOpen);

    if (!nextOpen) {
      resetSearch();
    }
  }

  function handleValueChange(user: OrganizationOwnerOption) {
    setOwner(user);
    field.handleChange(user.id);

    resetSearch();
    setOpen(false);
  }

  function handleClear() {
    setOwner(null);
    field.handleChange("");

    resetSearch();
    setOpen(false);
  }

  function handleSearchChange(value: string) {
    setInputValue(value);
    debouncedSetSearch(value);
  }

  function resetSearch() {
    debouncedSetSearch.cancel();

    setInputValue("");
    setSearch("");
    setPage(1);
  }
}

type UserAvatarProps = {
  user: OrganizationOwnerOption;
  size?: "default" | "sm";
};

function UserAvatar({ user, size = "default" }: UserAvatarProps) {
  return (
    <Avatar className="shrink-0" size={size}>
      {user.avatar ? <AvatarImage src={user.avatar} alt={user.name} /> : null}

      <AvatarFallback>{getInitials(user.name)}</AvatarFallback>
    </Avatar>
  );
}
