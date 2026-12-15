import { Combobox as ComboboxPrimitive } from "@base-ui/react";
import { ChevronDown, Plus, Search } from "lucide-react";
import { useRef, useState } from "react";
import type { ReactNode } from "react";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  Combobox,
  ComboboxCollection,
  ComboboxContent,
  ComboboxGroup,
  ComboboxItem,
  ComboboxLabel,
  ComboboxList,
} from "@/components/ui/combobox";
import { cn } from "@/lib/utils";

import { StatusBadge, StatusDot } from "./status-badge";
import type { StatusDotTone } from "./status-badge";

/** Green and ochre keep their usual meaning; anything else is plain. */
export type PickerStatusTone = "on-time" | "at-risk";

export type PickerOption = {
  id: string;
  name: string;
  /** One short detail after the name: "At the Ontario yard · TRK 108". */
  detail?: string;
  /** Initials for people, an icon for places and companies. */
  lead: { initials: string } | { icon: ReactNode };
  /** One status on the right: "There in 15m", "Used 14 times". */
  status?: { label: string; tone?: PickerStatusTone };
  /** Stays in the list, dimmed; `detail` says why it cannot be picked. */
  disabled?: boolean;
};

export type PickerSection<TOption extends PickerOption> = {
  /** "Suggested for this pickup", then "Everyone else". */
  label: string;
  options: TOption[];
};

export type PickerFilterOption = {
  value: string;
  label: string;
  count: number;
  tone?: StatusDotTone;
};

type PickerProps<TOption extends PickerOption> = {
  /** Recommended or recent first, then everything else. */
  sections: PickerSection<TOption>[];
  /** For a field at the top of a dialog with no space above it. */
  openBelow?: boolean;
  value: TOption | null;
  onValueChange: (option: TOption) => void;
  placeholder: string;
  /**
   * The way out, always last: "No driver yet", "Add a new customer". Left out
   * when the person cannot take it (no permission to add a customer).
   */
  footer?: { label: string; detail?: string; onSelect: () => void };
  /** Server pagination: a "Load more" button under the list. */
  loadMore?: { onLoadMore: () => void; loading: boolean };
  /** The list (or its next page) failed to load; offers a retry. */
  error?: { message: string; onRetry: () => void };
  /** Status pills with counts; only worth it for lists longer than about eight. */
  filters?: {
    options: PickerFilterOption[];
    value: string;
    onValueChange: (value: string) => void;
  };
  /**
   * For server-side search: called as the user types, and the caller passes
   * matching `sections`. Without it the picker filters by name and detail.
   */
  onSearchChange?: (search: string) => void;
  /** `regular` (52px) shows the chosen detail; `compact` (40px) one line. */
  size?: "regular" | "compact";
  invalid?: boolean;
  disabled?: boolean;
  loading?: boolean;
  /** For forms that mark the field touched when focus leaves it. */
  onBlur?: () => void;
  /** Shown when nothing matches the search. */
  emptyText?: string;
  id?: string;
  "aria-label"?: string;
  "aria-labelledby"?: string;
  "aria-describedby"?: string;
};

const FOOTER_ID = "__picker-footer__";

type PickerGroup = { key: string; label: string | null; items: string[] };

/**
 * The one way to choose a customer, place, driver, carrier, person or load.
 * A field you type into opens a floating list: optional status filters,
 * sections, one-line rows, and (when given) a footer action that is always last.
 * ↑ ↓ move, ↵ chooses, Esc closes without changing anything.
 */
export function Picker<TOption extends PickerOption>({
  sections,
  openBelow,
  value,
  onValueChange,
  placeholder,
  footer,
  loadMore,
  error,
  filters,
  onSearchChange,
  size = "regular",
  invalid = false,
  disabled = false,
  loading = false,
  onBlur,
  emptyText = "Nothing matches that search.",
  id,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  "aria-describedby": ariaDescribedBy,
}: PickerProps<TOption>) {
  const fieldRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");

  const visibleSections = onSearchChange
    ? sections
    : filterSections(sections, search);
  const optionsById = new Map(
    sections
      .flatMap((section) => section.options)
      .map((option) => [option.id, option])
  );
  const noMatches = visibleSections.every(
    (section) => section.options.length === 0
  );

  const groups: PickerGroup[] = [
    ...visibleSections
      .filter((section) => section.options.length > 0)
      .map((section) => ({
        key: section.label,
        label: section.label,
        items: section.options.map((option) => option.id),
      })),
    ...(footer ? [{ key: FOOTER_ID, label: null, items: [FOOTER_ID] }] : []),
  ];

  function changeSearch(next: string) {
    setSearch(next);
    onSearchChange?.(next);
  }

  const showChoice = value !== null && !open;

  return (
    <Combobox
      autoHighlight
      disabled={disabled}
      filter={null}
      inputValue={open ? search : (value?.name ?? "")}
      itemToStringLabel={(itemId: string) =>
        itemId === FOOTER_ID
          ? (footer?.label ?? "")
          : (optionsById.get(itemId)?.name ?? "")
      }
      items={groups}
      onInputValueChange={(next, details) => {
        if (
          details.reason === "input-change" ||
          details.reason === "input-clear"
        ) {
          changeSearch(next);
        }
      }}
      onOpenChange={(next) => {
        setOpen(next);

        if (!next && search !== "") {
          changeSearch("");
        }
      }}
      onValueChange={(itemId: string | null) => {
        if (itemId === FOOTER_ID) {
          footer?.onSelect();
          return;
        }

        const option = itemId ? optionsById.get(itemId) : undefined;

        if (option) {
          onValueChange(option);
        }
      }}
      open={open}
      value={value?.id ?? null}
    >
      <div
        className={cn(
          "border-input bg-background rounded-field relative flex w-full items-center gap-3 border px-3 shadow-xs transition-[border-color,box-shadow]",
          size === "regular"
            ? "min-h-[52px] py-2"
            : "min-h-10 gap-2.5 py-1 max-md:min-h-11",
          "focus-within:border-ring focus-within:ring-ring/20 focus-within:ring-3",
          invalid &&
            "border-destructive-text ring-destructive-soft focus-within:border-destructive-text focus-within:ring-destructive-soft ring-3",
          disabled && "bg-wash text-subtle-foreground shadow-none"
        )}
        data-slot="picker-field"
        ref={fieldRef}
      >
        {showChoice ? (
          <ChosenOption option={value} size={size} />
        ) : (
          <Search
            aria-hidden="true"
            className="text-muted-foreground pointer-events-none size-4 shrink-0"
          />
        )}
        <ComboboxPrimitive.Input
          aria-describedby={ariaDescribedBy}
          aria-invalid={invalid || undefined}
          aria-label={ariaLabel}
          aria-labelledby={ariaLabelledBy}
          className={cn(
            "placeholder:text-subtle-foreground absolute inset-0 min-w-0 rounded-[inherit] bg-transparent pr-10 text-sm outline-none disabled:cursor-not-allowed",
            size === "regular" ? "pl-[39px]" : "pl-[37px]",
            // The chosen option is drawn underneath; the input still holds
            // its name for screen readers and takes the click that opens.
            showChoice &&
              "cursor-pointer text-transparent caret-transparent selection:bg-transparent"
          )}
          id={id}
          onBlur={onBlur}
          placeholder={showChoice ? undefined : placeholder}
        />
        <ComboboxPrimitive.Trigger
          aria-label="Show options"
          className="text-muted-foreground hover:text-foreground relative z-10 ml-auto flex size-6 shrink-0 items-center justify-center rounded-md outline-none disabled:pointer-events-none"
        >
          <ChevronDown aria-hidden="true" className="size-4" />
        </ComboboxPrimitive.Trigger>
      </div>
      <ComboboxContent
        anchor={fieldRef}
        collisionAvoidance={
          openBelow ? { side: "none", align: "shift" } : undefined
        }
        className="min-w-(--anchor-width) rounded-xl"
      >
        {filters ? <PickerFilters {...filters} /> : null}
        {loading ? <PickerNotice>Loading…</PickerNotice> : null}
        {error ? <PickerError {...error} /> : null}
        {!(loading || error) && noMatches ? (
          <PickerNotice>{emptyText}</PickerNotice>
        ) : null}
        <ComboboxList className="pt-1.5">
          {(group: PickerGroup) => (
            <ComboboxGroup
              className={cn(
                group.key === FOOTER_ID &&
                  "border-border-soft mt-1.5 border-t pt-1.5"
              )}
              items={group.items}
              key={group.key}
            >
              {group.label ? (
                <ComboboxLabel>{group.label}</ComboboxLabel>
              ) : null}
              <ComboboxCollection>
                {(itemId: string) =>
                  itemId === FOOTER_ID && footer ? (
                    <ComboboxItem key={itemId} value={itemId}>
                      <PickerRowContent
                        detail={footer.detail}
                        lead={<FooterLead />}
                        name={footer.label}
                      />
                    </ComboboxItem>
                  ) : (
                    <PickerOptionItem
                      key={itemId}
                      option={optionsById.get(itemId)}
                    />
                  )
                }
              </ComboboxCollection>
            </ComboboxGroup>
          )}
        </ComboboxList>
        {loadMore ? (
          <div className="px-2 pb-2">
            <PickerPopupButton
              disabled={loadMore.loading}
              onClick={loadMore.onLoadMore}
            >
              {loadMore.loading ? "Loading…" : "Load more"}
            </PickerPopupButton>
          </div>
        ) : null}
      </ComboboxContent>
    </Combobox>
  );
}

/** Keeps sections whose options match the search by name or detail. */
function filterSections<TOption extends PickerOption>(
  sections: PickerSection<TOption>[],
  search: string
) {
  const query = search.trim().toLowerCase();

  if (query === "") {
    return sections;
  }

  return sections.map((section) => ({
    ...section,
    options: section.options.filter((option) =>
      `${option.name} ${option.detail ?? ""}`.toLowerCase().includes(query)
    ),
  }));
}

type PickerOptionItemProps = { option: PickerOption | undefined };

function PickerOptionItem({ option }: PickerOptionItemProps) {
  if (!option) {
    return null;
  }

  return (
    <ComboboxItem disabled={option.disabled} value={option.id}>
      <PickerRowContent
        detail={option.detail}
        lead={<OptionLead lead={option.lead} />}
        name={option.name}
        status={option.status}
      />
    </ComboboxItem>
  );
}

type PickerRowContentProps = {
  lead: ReactNode;
  name: string;
  detail?: string;
  status?: PickerOption["status"];
};

const statusTextClasses: Record<PickerStatusTone, string> = {
  "on-time": "text-success-text font-medium",
  "at-risk": "text-warning-text font-medium",
};

/** One line: who or what, a short detail, and one status on the right. */
function PickerRowContent({
  lead,
  name,
  detail,
  status,
}: PickerRowContentProps) {
  return (
    <>
      {lead}
      <span className="shrink-0 font-medium">{name}</span>
      <span className="text-muted-foreground text-meta min-w-0 flex-1 truncate">
        {detail}
      </span>
      {status ? (
        <span
          className={cn(
            "text-muted-foreground text-meta shrink-0 whitespace-nowrap",
            status.tone && statusTextClasses[status.tone]
          )}
        >
          {status.label}
        </span>
      ) : null}
    </>
  );
}

type OptionLeadProps = { lead: PickerOption["lead"]; chosen?: boolean };

function OptionLead({ lead, chosen = false }: OptionLeadProps) {
  if ("icon" in lead) {
    return (
      <span
        aria-hidden="true"
        className={cn(
          "bg-accent text-foreground/80 flex shrink-0 items-center justify-center rounded-md shadow-[inset_0_0_0_1px_var(--border-soft)] [&_svg]:size-[13px]",
          chosen ? "size-7 [&_svg]:size-4" : "size-6"
        )}
      >
        {lead.icon}
      </span>
    );
  }

  return (
    <Avatar
      aria-hidden="true"
      className={chosen ? undefined : "size-6"}
      size="default"
      tone={chosen ? "selected" : "default"}
    >
      <AvatarFallback>{lead.initials}</AvatarFallback>
    </Avatar>
  );
}

function FooterLead() {
  return (
    <Avatar aria-hidden="true" className="size-6" tone="unassigned">
      <AvatarFallback>
        <Plus className="size-3" />
      </AvatarFallback>
    </Avatar>
  );
}

type ChosenOptionProps = {
  option: PickerOption;
  size: "regular" | "compact";
};

const chosenBadgeTones = {
  "on-time": "on-time",
  "at-risk": "at-risk",
} as const;

/** The choice in one row, drawn under the transparent input. */
function ChosenOption({ option, size }: ChosenOptionProps) {
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none flex min-w-0 flex-1 items-center gap-3 pr-1"
    >
      <span
        className={cn("shrink-0", size === "compact" && "[&>*]:size-[22px]")}
      >
        <OptionLead chosen lead={option.lead} />
      </span>
      {size === "regular" ? (
        <span className="grid min-w-0 flex-1 leading-tight">
          <span className="truncate text-sm font-medium">{option.name}</span>
          {option.detail ? (
            <span className="text-muted-foreground text-meta truncate">
              {option.detail}
            </span>
          ) : null}
        </span>
      ) : (
        // One line: the name, then the detail where it fits.
        <span className="min-w-0 flex-1 truncate text-sm leading-tight font-medium">
          {option.name}
          {option.detail ? (
            <span className="text-muted-foreground font-normal">
              {" "}
              · {option.detail}
            </span>
          ) : null}
        </span>
      )}
      {option.status ? (
        <StatusBadge
          tone={
            option.status.tone
              ? chosenBadgeTones[option.status.tone]
              : "neutral"
          }
        >
          {option.status.label}
        </StatusBadge>
      ) : null}
    </span>
  );
}

type PickerFiltersProps = NonNullable<PickerProps<PickerOption>["filters"]>;

/** Status pills with counts; the pressed one narrows the list. */
function PickerFilters({ options, value, onValueChange }: PickerFiltersProps) {
  return (
    <div
      aria-label="Filter the list"
      className="flex flex-wrap gap-1.5 px-2 pt-2"
      role="group"
    >
      {options.map((option) => {
        const pressed = option.value === value;

        return (
          <button
            aria-pressed={pressed}
            className={cn(
              "border-input bg-background text-muted-foreground hover:text-foreground focus-visible:ring-ring/25 text-meta inline-flex h-[30px] items-center gap-2 rounded-full border px-[11px] font-medium outline-none focus-visible:ring-3",
              pressed &&
                "border-foreground text-foreground ring-foreground ring-1"
            )}
            key={option.value}
            onClick={() => onValueChange(option.value)}
            // Keeps focus in the search field so typing carries on.
            onMouseDown={(event) => event.preventDefault()}
            type="button"
          >
            {option.tone ? <StatusDot tone={option.tone} /> : null}
            {option.label}
            <b className="text-foreground font-semibold tabular-nums">
              {option.count}
            </b>
          </button>
        );
      })}
    </div>
  );
}

type PickerPopupButtonProps = {
  children: ReactNode;
  disabled?: boolean;
  onClick: () => void;
};

/** A plain button inside the open list that keeps focus in the search field. */
function PickerPopupButton({
  children,
  disabled = false,
  onClick,
}: PickerPopupButtonProps) {
  return (
    <button
      className="border-input text-control hover:bg-accent focus-visible:ring-ring/25 inline-flex h-8 w-full items-center justify-center rounded-md border font-medium outline-none focus-visible:ring-3 disabled:opacity-60 max-md:h-11"
      disabled={disabled}
      onClick={onClick}
      // Keeps focus in the search field so the list stays open.
      onMouseDown={(event) => event.preventDefault()}
      type="button"
    >
      {children}
    </button>
  );
}

type PickerErrorProps = NonNullable<PickerProps<PickerOption>["error"]>;

function PickerError({ message, onRetry }: PickerErrorProps) {
  return (
    <div className="grid gap-2 px-4 pt-3 pb-1">
      <p className="text-destructive-text text-control" role="alert">
        {message}
      </p>
      <PickerPopupButton onClick={onRetry}>Retry</PickerPopupButton>
    </div>
  );
}

function PickerNotice({ children }: { children: ReactNode }) {
  return (
    <p className="text-muted-foreground text-control px-4 pt-3 pb-1">
      {children}
    </p>
  );
}
