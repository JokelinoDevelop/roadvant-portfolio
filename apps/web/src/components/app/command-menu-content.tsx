import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Command as CommandPrimitive } from "cmdk";
import { CornerDownLeft, Plus, Search } from "lucide-react";
import { useState } from "react";
import type { ReactNode } from "react";
import { useDebounce } from "use-debounce";

import { Kbd } from "@/components/ui/kbd";
import { useOpenCreateDelivery } from "@/features/deliveries/create-delivery/create-delivery-provider";
import { deliveriesQueries } from "@/features/deliveries/deliveries.queries";
import { DeliveryStatusGlyph } from "@/features/deliveries/shared/delivery-status-glyph";

import type { CommandMenuAction, CommandMenuDestination } from "./command-menu";

const SEARCH_MIN_LENGTH = 2;
const SEARCH_DEBOUNCE_MS = 200;
const SEARCH_RESULT_LIMIT = 10;

type CommandMenuContentProps = {
  organizationId: string | null | undefined;
  /** Commands the current page offers. */
  actions: CommandMenuAction[];
  destinations: CommandMenuDestination[];
  onDone: () => void;
};

/**
 * Mounted only while the menu is open, so each opening starts from an empty
 * query. Filtering is ours: deliveries come back already matched by the API,
 * and destinations match on their label.
 */
export function CommandMenuContent({
  actions,
  organizationId,
  destinations,
  onDone,
}: CommandMenuContentProps) {
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [debouncedQuery] = useDebounce(query.trim(), SEARCH_DEBOUNCE_MS);
  const searchTerm =
    debouncedQuery.length >= SEARCH_MIN_LENGTH ? debouncedQuery : "";

  const deliveriesQuery = useQuery({
    ...deliveriesQueries.list(organizationId ?? "", {
      page: 1,
      pageSize: SEARCH_RESULT_LIMIT,
      search: searchTerm,
      status: "all",
    }),
    enabled: Boolean(organizationId && searchTerm),
  });

  const openCreateDelivery = useOpenCreateDelivery();
  const normalizedQuery = query.trim().toLowerCase();
  const matches = (label: string) =>
    label.toLowerCase().includes(normalizedQuery);
  const matchingDestinations = destinations.filter((destination) =>
    matches(destination.label)
  );
  const matchingActions = [
    ...actions,
    ...(openCreateDelivery
      ? [
          {
            icon: <Plus />,
            id: "new-delivery",
            label: "New load",
            onSelect: openCreateDelivery,
          },
        ]
      : []),
  ].filter((action) => matches(action.label));
  const deliveries = searchTerm ? (deliveriesQuery.data?.data ?? []) : [];
  const isSearching =
    query.trim().length >= SEARCH_MIN_LENGTH &&
    (query.trim() !== debouncedQuery || deliveriesQuery.isFetching);

  return (
    <CommandPrimitive loop shouldFilter={false}>
      <div className="text-subtle-foreground flex h-12 items-center gap-2.5 border-b px-4">
        <Search aria-hidden="true" className="size-4" />
        <CommandPrimitive.Input
          className="text-foreground placeholder:text-subtle-foreground h-full flex-1 bg-transparent text-base outline-none"
          onValueChange={setQuery}
          placeholder="Search loads or drivers, or type a page…"
          value={query}
        />
      </div>
      <CommandPrimitive.List className="max-h-96 scroll-py-1.5 overflow-y-auto p-1.5">
        <CommandPrimitive.Empty className="text-muted-foreground py-8 text-center">
          {isSearching ? "Searching…" : "No results."}
        </CommandPrimitive.Empty>

        {deliveries.length > 0 ? (
          <CommandMenuGroup heading="Loads">
            {deliveries.map((delivery) => (
              <CommandMenuItem
                key={delivery.id}
                onSelect={() => {
                  onDone();
                  void navigate({
                    params: { id: delivery.id },
                    to: "/deliveries/$id",
                  });
                }}
                value={`delivery-${delivery.id}`}
              >
                <DeliveryStatusGlyph status={delivery.status} />
                <span className="font-medium">{delivery.loadNumber}</span>
                <span className="text-subtle-foreground ml-auto truncate text-xs">
                  {delivery.customer.name}
                </span>
              </CommandMenuItem>
            ))}
          </CommandMenuGroup>
        ) : null}

        {matchingActions.length > 0 ? (
          <CommandMenuGroup heading="Actions">
            {matchingActions.map((action) => (
              <CommandMenuItem
                key={action.id}
                onSelect={() => {
                  onDone();
                  action.onSelect();
                }}
                value={`action-${action.id}`}
              >
                {action.icon}
                {action.label}
              </CommandMenuItem>
            ))}
          </CommandMenuGroup>
        ) : null}

        {matchingDestinations.length > 0 ? (
          <CommandMenuGroup heading="Go to">
            {matchingDestinations.map((destination) => (
              <CommandMenuItem
                key={destination.label}
                onSelect={() => {
                  onDone();
                  void navigate({ to: destination.to });
                }}
                value={`destination-${destination.label}`}
              >
                {destination.icon}
                {destination.label}
              </CommandMenuItem>
            ))}
          </CommandMenuGroup>
        ) : null}
      </CommandPrimitive.List>
      <div className="text-subtle-foreground flex items-center gap-3.5 border-t px-3.5 py-2 text-xs">
        <span className="inline-flex items-center gap-1.5">
          <Kbd>↑</Kbd>
          <Kbd>↓</Kbd>
          Move
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Kbd>
            <CornerDownLeft className="size-2.5" />
          </Kbd>
          Open
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Kbd>Esc</Kbd>
          Close
        </span>
      </div>
    </CommandPrimitive>
  );
}

type CommandMenuGroupProps = {
  heading: string;
  children: ReactNode;
};

function CommandMenuGroup({ heading, children }: CommandMenuGroupProps) {
  return (
    <CommandPrimitive.Group
      className="**:[[cmdk-group-heading]]:text-subtle-foreground **:[[cmdk-group-heading]]:text-2xs **:[[cmdk-group-heading]]:px-2.5 **:[[cmdk-group-heading]]:pt-2 **:[[cmdk-group-heading]]:pb-1 **:[[cmdk-group-heading]]:font-medium"
      heading={heading}
    >
      {children}
    </CommandPrimitive.Group>
  );
}

type CommandMenuItemProps = {
  value: string;
  onSelect: () => void;
  children: ReactNode;
};

function CommandMenuItem({ value, onSelect, children }: CommandMenuItemProps) {
  return (
    <CommandPrimitive.Item
      className="data-[selected=true]:bg-muted [&>svg.lucide]:text-subtle-foreground flex h-9 cursor-default items-center gap-2.5 rounded-md px-2.5 outline-none select-none [&_svg]:shrink-0 [&>svg.lucide]:size-4"
      onSelect={onSelect}
      value={value}
    >
      {children}
    </CommandPrimitive.Item>
  );
}
