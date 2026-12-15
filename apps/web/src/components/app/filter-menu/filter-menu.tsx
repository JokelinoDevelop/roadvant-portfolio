import type { PopoverRootChangeEventDetails } from "@base-ui/react/popover";
import { Command as CommandPrimitive } from "cmdk";
import { Check, ChevronRight, ListFilter } from "lucide-react";
import { useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { useHotkey } from "@/hooks/use-hotkey";
import { cn } from "@/lib/utils";

import { menuTriggerClassNames } from "../display-menu";
import type { MenuTriggerAppearance } from "../display-menu";
import {
  filterPanelWidth,
  isToggleField,
  matchesFilterQuery,
} from "./filter-field";
import type { FilterField } from "./filter-field";
import {
  FilterFieldPanel,
  FilterMenuItem,
  FilterOptionsMessage,
} from "./filter-options";

type FilterMenuProps = {
  fields: FilterField[];
  appearance?: MenuTriggerAppearance;
};

/**
 * Linear-style Filter button. The menu lists the fields; pointing at one, or
 * → / Enter on it, opens its values in a popover beside it. `F` opens the
 * menu from anywhere on the page.
 */
export function FilterMenu({
  fields,
  appearance = "toolbar",
}: FilterMenuProps) {
  const [open, setOpen] = useState(false);

  useHotkey("f", () => setOpen(true));

  return (
    <Popover onOpenChange={setOpen} open={open}>
      <PopoverTrigger
        render={
          <Button
            aria-label="Filter"
            className={menuTriggerClassNames[appearance]}
            size={appearance === "header" ? "default" : "sm"}
            variant={appearance === "header" ? "outline" : "ghost"}
          />
        }
      >
        <ListFilter aria-hidden="true" />
        <span className="hidden sm:inline">Filter</span>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-60 gap-0 p-0">
        {open ? (
          <FilterFieldMenu fields={fields} onDone={() => setOpen(false)} />
        ) : null}
      </PopoverContent>
    </Popover>
  );
}

/**
 * Whether a close request from the values popover should close it. The field
 * list picks and switches fields itself, so pressing it, or focus passing
 * through it, keeps the panel; Escape and leaving both menus close it.
 */
function closesPanel(
  details: PopoverRootChangeEventDetails,
  menu: HTMLElement | null
) {
  const inMenu = (node: EventTarget | null) =>
    node instanceof Node && Boolean(menu?.contains(node));

  if (details.reason === "outside-press") {
    return !inMenu(details.event.target);
  }

  if (details.reason === "focus-out" && details.event instanceof FocusEvent) {
    const next = details.event.relatedTarget;

    return next !== null && !inMenu(next);
  }

  return true;
}

/** Where keyboard focus lands in a panel: its search, or its control. */
function firstTabbable(panel: HTMLElement | null) {
  return panel?.querySelector<HTMLElement>(
    "input, button:not([disabled]), select, [tabindex]:not([tabindex='-1'])"
  );
}

type FilterFieldMenuProps = {
  fields: FilterField[];
  onDone: () => void;
};

type OpenField = {
  id: string;
  /** Opened from the keyboard, so its search takes focus. */
  focus: boolean;
};

function FilterFieldMenu({ fields, onDone }: FilterFieldMenuProps) {
  const [query, setQuery] = useState("");
  const [highlighted, setHighlighted] = useState("");
  const [openField, setOpenField] = useState<OpenField | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef(new Map<string, HTMLElement>());
  const menuRef = useRef<HTMLDivElement>(null);

  const matching = fields.filter((field) =>
    matchesFilterQuery(field.label, query)
  );

  const shownField = fields.find((field) => field.id === openField?.id);
  const panelField =
    shownField && !isToggleField(shownField) ? shownField : undefined;

  function open(field: FilterField, focus: boolean) {
    setHighlighted(field.id);

    if (isToggleField(field)) {
      setOpenField(null);

      return;
    }

    // Already open from pointing at it: the popover won't refocus, so move
    // focus into its search here.
    if (focus && openField?.id === field.id) {
      firstTabbable(panelRef.current)?.focus();

      return;
    }

    setOpenField({ focus, id: field.id });
  }

  function closePanel() {
    setOpenField(null);
    inputRef.current?.focus();
  }

  return (
    <CommandPrimitive
      className="flex flex-col"
      loop
      ref={menuRef}
      onKeyDown={(event) => {
        const field = matching.find(({ id }) => id === highlighted);

        if (event.key === "ArrowRight" && field && !isToggleField(field)) {
          event.preventDefault();
          open(field, true);
        }
      }}
      onValueChange={setHighlighted}
      shouldFilter={false}
      value={highlighted}
    >
      <div className="flex h-9 items-center gap-2 border-b px-3">
        <CommandPrimitive.Input
          aria-label="Add filter"
          autoFocus
          className="placeholder:text-subtle-foreground min-w-0 flex-1 bg-transparent text-sm outline-none"
          onValueChange={(value) => {
            setQuery(value);
            setOpenField(null);
          }}
          placeholder="Add filter…"
          ref={inputRef}
          value={query}
        />
        <Kbd aria-hidden="true">F</Kbd>
      </div>
      <CommandPrimitive.List className="no-scrollbar max-h-80 scroll-py-1 overflow-y-auto p-1">
        {matching.length === 0 ? (
          <FilterOptionsMessage>No filters match.</FilterOptionsMessage>
        ) : null}
        {matching.map((field) => (
          <FilterMenuItem
            aria-checked={isToggleField(field) ? field.checked : undefined}
            className={cn(
              openField?.id === field.id && "bg-muted",
              "data-[selected=true]:bg-muted"
            )}
            key={field.id}
            // cmdk owns the item's pointermove (it highlights), so hover
            // opening listens for pointerenter instead.
            onPointerEnter={() => {
              if (openField?.id !== field.id) {
                open(field, false);
              }
            }}
            onSelect={() => {
              if (isToggleField(field)) {
                field.onToggle();
                onDone();
              } else {
                open(field, true);
              }
            }}
            ref={(element) => {
              if (element) {
                itemRefs.current.set(field.id, element);
              } else {
                itemRefs.current.delete(field.id);
              }
            }}
            value={field.id}
          >
            {field.icon}
            <span className="flex-1 truncate">{field.label}</span>
            {isToggleField(field) ? (
              <>
                {field.count === undefined ? null : (
                  <span className="text-subtle-foreground text-xs tabular-nums">
                    {field.count}
                  </span>
                )}
                <Check
                  className={cn(
                    "text-foreground",
                    !field.checked && "invisible"
                  )}
                />
              </>
            ) : (
              <ChevronRight className="text-subtle-foreground" />
            )}
          </FilterMenuItem>
        ))}
      </CommandPrimitive.List>

      {panelField && openField ? (
        <Popover
          // A new field remounts, so its opening runs initial focus again.
          key={panelField.id}
          onOpenChange={(next, details) => {
            if (!next && closesPanel(details, menuRef.current)) {
              closePanel();
            }
          }}
          open
        >
          <PopoverContent
            align="start"
            alignOffset={-4}
            anchor={itemRefs.current.get(panelField.id)}
            className={cn("gap-0 p-0", filterPanelWidth(panelField))}
            finalFocus={false}
            initialFocus={openField.focus}
            // Its keys stay in the panel: in React they would bubble through
            // the portal to the field list, which owns → and Enter.
            onKeyDown={(event) => event.stopPropagation()}
            ref={panelRef}
            side="right"
            sideOffset={8}
          >
            <FilterFieldPanel
              field={panelField}
              onBack={closePanel}
              onDone={onDone}
            />
          </PopoverContent>
        </Popover>
      ) : null}
    </CommandPrimitive>
  );
}
