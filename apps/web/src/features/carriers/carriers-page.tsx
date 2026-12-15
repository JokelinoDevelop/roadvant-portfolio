import { useQuery } from "@tanstack/react-query";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { useMemo, useState } from "react";

import { useCommandMenuActions } from "@/components/app/command-menu";
import type { CommandMenuAction } from "@/components/app/command-menu";
import { listPageClasses } from "@/components/app/list-card";
import { ListPageHeader } from "@/components/app/list-page-header";
import { TopBar } from "@/components/app/top-bar";
import { TableSearch } from "@/components/table/table-search";
import { Button } from "@/components/ui/button";
import { useOrganizationPermission } from "@/features/organizations/organization-permissions";

import { carriersQueries } from "./carriers.queries";
import { CreateCarrierDialog } from "./create-carrier/create-carrier-dialog";
import type { CarrierListSearch } from "./shared/carrier-list-search";
import { CarriersRowDialogsProvider } from "./table/carriers-row-dialogs";
import { CarriersTable } from "./table/carriers-table";
import type { CarrierView } from "./table/carriers-table";

type CarriersPageProps = {
  organizationId: string;
};

export function CarriersPage({ organizationId }: CarriersPageProps) {
  const search = useSearch({ from: "/_protected/carriers/" });
  const navigate = useNavigate({ from: "/carriers/" });
  const [creating, setCreating] = useState(false);
  const canAddCarriers = useOrganizationPermission({ carrier: ["create"] });

  const commandActions = useMemo<CommandMenuAction[]>(
    () =>
      canAddCarriers
        ? [
            {
              icon: <Plus />,
              id: "carriers:create",
              label: "Add carrier",
              onSelect: () => setCreating(true),
            },
          ]
        : [],
    [canAddCarriers]
  );

  useCommandMenuActions(commandActions);

  const view: CarrierView = search.archived ? "archived" : search.status;

  function showView(next: CarrierView) {
    void navigate({
      search: (previous) => ({
        ...previous,
        archived: next === "archived",
        // Blocking only matters for carriers that can still take loads.
        status: next === "archived" ? "all" : next,
        page: 1,
      }),
    });
  }

  return (
    <div className={listPageClasses.page}>
      <TopBar />
      <CreateCarrierDialog
        key={`create-${organizationId}`}
        organizationId={organizationId}
        open={creating}
        onOpenChange={setCreating}
        // Straight to its page, where emails, terms and drivers go in.
        onCreated={(carrier) => {
          void navigate({
            params: { carrierId: carrier.id },
            to: "/carriers/$carrierId",
          });
        }}
      />
      <div className={listPageClasses.body}>
        <ListPageHeader
          eyebrow={
            <CarriersCount organizationId={organizationId} search={search} />
          }
          title="Carriers"
        >
          <TableSearch
            className="sm:w-80"
            placeholder="Filter by name, MC or DOT…"
          />
          {canAddCarriers ? (
            <Button onClick={() => setCreating(true)} type="button">
              <Plus aria-hidden="true" />
              Add carrier
            </Button>
          ) : null}
        </ListPageHeader>
        <CarriersRowDialogsProvider organizationId={organizationId}>
          <CarriersTable
            key={`table-${organizationId}`}
            onAdd={canAddCarriers ? () => setCreating(true) : undefined}
            onClearFilters={() => {
              void navigate({
                search: (previous) => ({
                  ...previous,
                  page: 1,
                  search: "",
                  status: "all",
                }),
              });
            }}
            onViewChange={showView}
            organizationId={organizationId}
            search={search}
            view={view}
          />
        </CarriersRowDialogsProvider>
      </div>
    </div>
  );
}

type CarriersCountProps = {
  organizationId: string;
  search: CarrierListSearch;
};

/** "5 carriers", "1 carrier · blocked": the list's own total, once it is known. */
function CarriersCount({ organizationId, search }: CarriersCountProps) {
  const { data } = useQuery(carriersQueries.list(organizationId, search));

  if (!data) {
    return null;
  }

  const { total } = data.meta;
  const carriers = total === 1 ? "1 carrier" : `${total} carriers`;

  if (search.archived) {
    return `${carriers} archived`;
  }

  return search.status === "all" ? carriers : `${carriers} · ${search.status}`;
}
