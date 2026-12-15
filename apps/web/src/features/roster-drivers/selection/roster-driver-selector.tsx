import { useQuery } from "@tanstack/react-query";
import { X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Picker } from "@/components/app/picker";
import type { PickerOption } from "@/components/app/picker";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { useOrganizationPermission } from "@/features/organizations/organization-permissions";
import { getInitials } from "@/utils/get-initials";

import {
  distanceLabel,
  driveLabel,
  feasibilityLabel,
} from "../candidates/candidate-labels";
import type { CandidatesPickup } from "../candidates/roster-driver-candidates.queries";
import { CreateRosterDriverDialog } from "../create-roster-driver/create-roster-driver-dialog";
import { rosterDriversQueries } from "../roster-drivers.queries";
import type {
  RosterDriver,
  RosterDriverListItem,
} from "../roster-drivers.types";
import { availabilityLabels } from "../shared/roster-driver-availability";
import { useRosterDriverOptions } from "./use-roster-driver-options";
import type { RankedOption } from "./use-roster-driver-options";

/** What a delivery form needs to show and submit a roster driver. */
export type SelectedRosterDriver = Pick<
  RosterDriverListItem,
  "id" | "name" | "archivedAt" | "truckNumber" | "trailerNumber"
> &
  Partial<Pick<RosterDriverListItem, "availability">>;

type DriverOption = PickerOption & {
  driver: RosterDriverListItem | RankedOption | null;
};

type RosterDriverSelectorProps = {
  organizationId: string;
  /**
   * The pickup drivers are ranked for: a saved load's or a located point
   * with its window; null while the pickup is not located.
   */
  pickup: CandidatesPickup | null;
  /** The selected driver's id, or "" for none. */
  value: string;
  selectedDriver?: SelectedRosterDriver | null;
  onChange: (driver: SelectedRosterDriver | null) => void;
  onBlur?: () => void;
  disabled?: boolean;
  /** Why the driver cannot change, shown below the field. */
  lockedReason?: string;
  /** What the empty field says; "Search your drivers" by default. */
  placeholder?: string;
  /** Leaves out the line on how the options are ordered. */
  quiet?: boolean;
  optional?: boolean;
};

/**
 * Picks the organization's own driver for a load, showing who is free and,
 * once the pickup is located, ranked by who can best take it. Only
 * unarchived drivers are offered; an archived one already on the load stays
 * shown. Ranking never blocks the choice: without it, drivers are searched
 * by name.
 */
export function RosterDriverSelector(props: RosterDriverSelectorProps) {
  return <ScopedRosterDriverSelector key={props.organizationId} {...props} />;
}

function ScopedRosterDriverSelector({
  organizationId,
  pickup,
  value,
  selectedDriver,
  onChange,
  onBlur,
  disabled,
  lockedReason,
  placeholder = "Search your drivers",
  quiet = false,
  optional,
}: RosterDriverSelectorProps) {
  const [search, setSearch] = useState("");
  const [creating, setCreating] = useState(false);
  const canAddDrivers = useOrganizationPermission({ rosterDriver: ["create"] });
  const alive = useRef(true);
  const inactive = disabled || Boolean(lockedReason);

  useEffect(() => {
    alive.current = true;

    return () => {
      alive.current = false;
    };
  }, []);

  const { options, query, ranking, searching } = useRosterDriverOptions(
    organizationId,
    pickup,
    search
  );

  const selectedDetail = useQuery(
    rosterDriversQueries.detail(
      organizationId,
      value,
      Boolean(value) && selectedDriver?.id !== value
    )
  );

  const selected =
    selectedDriver?.id === value ? selectedDriver : selectedDetail.data;

  function created(driver: RosterDriver) {
    if (alive.current && driver.organizationId === organizationId) {
      setSearch("");
      onChange(driver);
    }
  }

  // Ranked drivers arrive in one answer; only the plain roster pages.
  const { listError, loadMore } = rosterPaging(
    ranking.ranked ? null : query,
    searching
  );

  const pickerOptions: DriverOption[] = options.map((driver) => ({
    id: driver.id,
    name: driver.name,
    ...optionFacts(driver),
    lead: { initials: getInitials(driver.name) },
    driver,
  }));

  const chosen: DriverOption | null =
    selected && selected.id === value
      ? {
          id: selected.id,
          name: selected.name,
          lead: { initials: getInitials(selected.name) },
          driver: null,
        }
      : null;

  return (
    <Field>
      <DriverLabel optional={optional} />
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <Picker
            disabled={inactive}
            emptyText="No drivers found. Add one to your roster."
            error={listError}
            footer={
              canAddDrivers
                ? {
                    label: "Add a new driver",
                    onSelect: () => setCreating(true),
                  }
                : undefined
            }
            id="rosterDriverId"
            loadMore={loadMore}
            loading={!ranking.ranked && (searching || query.isPending)}
            onBlur={onBlur}
            onSearchChange={setSearch}
            onValueChange={(option) => {
              if (option.driver && !searching && alive.current) {
                onChange(option.driver);
              }
            }}
            placeholder={placeholder}
            sections={[
              {
                label: ranking.ranked ? "Best for this pickup" : "Your drivers",
                options: pickerOptions,
              },
            ]}
            size="compact"
            value={chosen}
          />
        </div>
        {value && !inactive ? (
          <Button
            aria-label="Remove driver"
            onClick={() => onChange(null)}
            size="icon"
            type="button"
            variant="ghost"
          >
            <X aria-hidden="true" />
          </Button>
        ) : null}
      </div>
      {canAddDrivers ? (
        <CreateRosterDriverDialog
          onCreated={created}
          onOpenChange={setCreating}
          open={creating}
          organizationId={organizationId}
        />
      ) : null}
      <SelectionHint lockedReason={lockedReason} selected={selected} />
      {lockedReason || quiet ? null : <RankingHint {...ranking} />}
    </Field>
  );
}

type RosterQuery = ReturnType<typeof useRosterDriverOptions>["query"];

/** The roster list's retry and "Load more", while it is not ranked. */
function rosterPaging(roster: RosterQuery | null, searching: boolean) {
  return {
    listError: roster?.isError
      ? {
          message: "Could not load drivers.",
          onRetry: () => {
            void roster.refetch();
          },
        }
      : undefined,
    loadMore: roster?.hasNextPage
      ? {
          loading: searching || roster.isFetchingNextPage,
          onLoadMore: () => {
            void roster.fetchNextPage();
          },
        }
      : undefined,
  };
}

const FEASIBILITY_TONES = {
  makes_it: "on-time",
  tight: "at-risk",
  late: undefined,
  unknown: undefined,
} as const;

/**
 * The row's detail and status: how far and how long a drive when ranked,
 * with whether they make the window; otherwise who is free.
 */
function optionFacts(
  driver: RosterDriverListItem | RankedOption
): Pick<PickerOption, "detail" | "status"> {
  if ("candidate" in driver) {
    const { candidate } = driver;
    const feasibility = feasibilityLabel(candidate.feasibility);

    return {
      detail: [
        availabilityLabels[candidate.availability.status],
        distanceLabel(candidate) ?? "Location unknown",
        driveLabel(candidate),
      ]
        .filter(Boolean)
        .join(" · "),
      status: feasibility
        ? {
            label: feasibility,
            tone: FEASIBILITY_TONES[candidate.feasibility],
          }
        : undefined,
    };
  }

  const { status, delivery } = driver.availability;

  return {
    detail: delivery
      ? `${availabilityLabels[status]} · ${delivery.loadNumber}`
      : availabilityLabels[status],
  };
}

type RankingHintProps = {
  ranked: boolean;
  located: boolean;
  failed: boolean;
};

/** How the options are ordered, and why they are not ranked when they are not. */
function RankingHint({ ranked, located, failed }: RankingHintProps) {
  if (ranked) {
    return (
      <FieldDescription>
        Free drivers first, then by drive time to the pickup. Does not account
        for hours of service.
      </FieldDescription>
    );
  }

  if (failed) {
    return (
      <FieldDescription>
        Drivers couldn&apos;t be ranked right now, so they are listed by name.
      </FieldDescription>
    );
  }

  return located ? null : (
    <FieldDescription>
      Ranking appears once the pickup address is located.
    </FieldDescription>
  );
}

type SelectionHintProps = {
  lockedReason: string | undefined;
  selected: SelectedRosterDriver | undefined | null;
};

/** Why the field is locked, the chosen driver's state, or that an archived driver stays. */
function SelectionHint({ lockedReason, selected }: SelectionHintProps) {
  if (lockedReason) {
    return <FieldDescription>{lockedReason}</FieldDescription>;
  }

  if (selected?.archivedAt) {
    return (
      <FieldDescription>
        Archived driver — the existing assignment is retained.
      </FieldDescription>
    );
  }

  const availability = selected?.availability;

  if (!availability || availability.status === "free") {
    return null;
  }

  return (
    <FieldDescription>
      {availabilityLabels[availability.status]}
      {availability.delivery ? ` on ${availability.delivery.loadNumber}` : ""}.
      They can still be offered this load.
    </FieldDescription>
  );
}

type DriverLabelProps = { optional?: boolean };
function DriverLabel({ optional }: DriverLabelProps) {
  return (
    <FieldLabel htmlFor="rosterDriverId">
      Driver
      {optional ? (
        <span className="text-muted-foreground text-meta font-normal">
          {" "}
          (optional)
        </span>
      ) : null}
    </FieldLabel>
  );
}
