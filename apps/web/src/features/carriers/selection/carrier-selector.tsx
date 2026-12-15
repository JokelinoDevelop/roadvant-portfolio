import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { Container, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useDebounce } from "use-debounce";

import { Picker } from "@/components/app/picker";
import type { PickerOption } from "@/components/app/picker";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { useOrganizationPermission } from "@/features/organizations/organization-permissions";

import { carriersQueries } from "../carriers.queries";
import type { Carrier } from "../carriers.types";
import { CreateCarrierDialog } from "../create-carrier/create-carrier-dialog";

/** What a delivery form needs to show and submit a carrier. */
export type SelectedCarrier = Pick<
  Carrier,
  "id" | "name" | "status" | "archivedAt"
>;

type CarrierOption = PickerOption & { carrier: SelectedCarrier | null };

const carrierLead = { icon: <Container /> };

type CarrierSelectorProps = {
  organizationId: string;
  /** The selected carrier's id, or "" for none. */
  value: string;
  selectedCarrier?: SelectedCarrier | null;
  onChange: (carrier: SelectedCarrier | null) => void;
  onBlur?: () => void;
  disabled?: boolean;
  /** Why the carrier cannot change, shown below the field. */
  lockedReason?: string;
};

/**
 * Picks the carrier hired for a load. Only active, unarchived carriers are
 * offered; a blocked or archived one already on the load stays shown.
 */
export function CarrierSelector(props: CarrierSelectorProps) {
  return <ScopedCarrierSelector key={props.organizationId} {...props} />;
}

function ScopedCarrierSelector({
  organizationId,
  value,
  selectedCarrier,
  onChange,
  onBlur,
  disabled,
  lockedReason,
}: CarrierSelectorProps) {
  const [search, setSearch] = useState("");
  const [creating, setCreating] = useState(false);
  const canAddCarriers = useOrganizationPermission({ carrier: ["create"] });
  const [debouncedSearch] = useDebounce(search.trim(), 300);
  const alive = useRef(true);
  const inactive = disabled || Boolean(lockedReason);

  useEffect(() => {
    alive.current = true;

    return () => {
      alive.current = false;
    };
  }, []);

  const query = useInfiniteQuery(
    carriersQueries.infiniteAssignable(organizationId, debouncedSearch)
  );

  const selectedDetail = useQuery(
    carriersQueries.detail(
      organizationId,
      value,
      Boolean(value) && selectedCarrier?.id !== value
    )
  );

  const selected =
    selectedCarrier?.id === value ? selectedCarrier : selectedDetail.data;

  const searching = search.trim() !== debouncedSearch;

  const byId = new Map(
    (searching ? [] : (query.data?.pages ?? []))
      .flatMap((page) => page.data)
      .map((carrier) => [carrier.id, carrier])
  );

  const loading = searching || query.isPending;

  function created(carrier: Carrier) {
    if (alive.current && carrier.organizationId === organizationId) {
      setSearch("");
      onChange(carrier);
    }
  }

  const options: CarrierOption[] = [...byId.values()].map((carrier) => ({
    id: carrier.id,
    name: carrier.name,
    detail: carrier.mcNumber ? `MC ${carrier.mcNumber}` : undefined,
    lead: carrierLead,
    carrier,
  }));

  const chosen: CarrierOption | null =
    selected && selected.id === value
      ? {
          id: selected.id,
          name: selected.name,
          lead: carrierLead,
          carrier: null,
        }
      : null;

  return (
    <Field>
      <FieldLabel htmlFor="carrierId">Carrier</FieldLabel>
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <Picker
            disabled={inactive}
            emptyText="No active carriers found."
            error={
              query.isError
                ? {
                    message: "Could not load carriers.",
                    onRetry: () => {
                      if (query.isFetchNextPageError) {
                        void query.fetchNextPage();
                      } else {
                        void query.refetch();
                      }
                    },
                  }
                : undefined
            }
            footer={
              canAddCarriers
                ? {
                    label: "Add a new carrier",
                    onSelect: () => setCreating(true),
                  }
                : undefined
            }
            id="carrierId"
            loadMore={
              query.hasNextPage
                ? {
                    loading: searching || query.isFetchingNextPage,
                    onLoadMore: () => {
                      void query.fetchNextPage();
                    },
                  }
                : undefined
            }
            loading={loading}
            onBlur={onBlur}
            onSearchChange={setSearch}
            onValueChange={(option) => {
              if (option.carrier && !searching && alive.current) {
                onChange(option.carrier);
              }
            }}
            placeholder="No carrier · search name, MC or DOT"
            sections={[{ label: "Active carriers", options }]}
            size="compact"
            value={chosen}
          />
        </div>
        {value && !inactive ? (
          <Button
            aria-label="Remove carrier"
            onClick={() => onChange(null)}
            size="icon"
            type="button"
            variant="ghost"
          >
            <X aria-hidden="true" />
          </Button>
        ) : null}
      </div>
      {canAddCarriers ? (
        <CreateCarrierDialog
          onCreated={created}
          onOpenChange={setCreating}
          open={creating}
          organizationId={organizationId}
        />
      ) : null}
      <SelectionHint lockedReason={lockedReason} selected={selected} />
      {selectedDetail.isError ? (
        <div className="text-destructive text-sm" role="alert">
          Could not load the selected carrier.{" "}
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => {
              void selectedDetail.refetch();
            }}
          >
            Retry
          </Button>
        </div>
      ) : null}
    </Field>
  );
}

type SelectionHintProps = {
  lockedReason: string | undefined;
  selected: SelectedCarrier | undefined | null;
};

/** Why the field is locked, or that a blocked or archived carrier stays on the load. */
function SelectionHint({ lockedReason, selected }: SelectionHintProps) {
  if (lockedReason) {
    return <FieldDescription>{lockedReason}</FieldDescription>;
  }

  if (selected?.archivedAt) {
    return (
      <FieldDescription>
        Archived carrier — the existing assignment is retained.
      </FieldDescription>
    );
  }

  return selected?.status === "blocked" ? (
    <FieldDescription>
      Blocked carrier — the existing assignment is retained.
    </FieldDescription>
  ) : null;
}
