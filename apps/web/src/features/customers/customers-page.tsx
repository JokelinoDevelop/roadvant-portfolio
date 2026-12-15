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
import { NotOnTeamState } from "@/features/team/teams/not-on-team-state";
import { teamsQueries } from "@/features/team/teams/teams.queries";
import { useCustomerAccess } from "@/features/team/teams/use-customer-access";

import { CreateCustomerDialog } from "./create-customer/create-customer-dialog";
import { customersQueries } from "./customers.queries";
import {
  customerViewOf,
  customerViewSearch,
  toCustomerListQuery,
} from "./shared/customer-list-search";
import type {
  CustomerListSearch,
  CustomerView,
} from "./shared/customer-list-search";
import { CustomersRowDialogsProvider } from "./table/customers-row-dialogs";
import { CustomersTable } from "./table/customers-table";

type CustomersPageProps = {
  organizationId: string;
};

export function CustomersPage({ organizationId }: CustomersPageProps) {
  const search = useSearch({ from: "/_protected/customers/" });
  const navigate = useNavigate({ from: "/customers/" });
  const [creating, setCreating] = useState(false);

  const canManageCustomers = useOrganizationPermission({
    customer: ["manage"],
  });

  const canManageTeams = useOrganizationPermission({ team: ["update"] });

  // "No team" matters only once the organization has teams to put them on.
  const { data: teams } = useQuery({
    ...teamsQueries.list(organizationId),
    enabled: canManageTeams,
  });

  const { onNoTeam } = useCustomerAccess(organizationId);

  const commandActions = useMemo<CommandMenuAction[]>(
    () =>
      canManageCustomers && !onNoTeam
        ? [
            {
              icon: <Plus />,
              id: "customers:create",
              label: "Add customer",
              onSelect: () => setCreating(true),
            },
          ]
        : [],
    [canManageCustomers, onNoTeam]
  );

  useCommandMenuActions(commandActions);

  function showView(next: CustomerView) {
    void navigate({
      search: (previous) => ({
        ...previous,
        ...customerViewSearch[next],
        page: 1,
      }),
    });
  }

  // They could not see a customer they added, so no list and no action.
  if (onNoTeam) {
    return (
      <>
        <TopBar />
        <NotOnTeamState />
      </>
    );
  }

  return (
    <div className={listPageClasses.page}>
      <TopBar />
      {canManageCustomers ? (
        <CreateCustomerDialog
          key={organizationId}
          // Straight to its page, where billing, places and contacts go in.
          onCreated={(customer) => {
            void navigate({
              params: { customerId: customer.id },
              to: "/customers/$customerId",
            });
          }}
          onOpenChange={setCreating}
          open={creating}
          organizationId={organizationId}
        />
      ) : null}
      <div className={listPageClasses.body}>
        <ListPageHeader
          eyebrow={
            <CustomersCount organizationId={organizationId} search={search} />
          }
          title="Customers"
        >
          <TableSearch className="sm:w-80" placeholder="Filter by company…" />
          {canManageCustomers ? (
            <Button onClick={() => setCreating(true)} type="button">
              <Plus aria-hidden="true" />
              Add customer
            </Button>
          ) : null}
        </ListPageHeader>
        <CustomersRowDialogsProvider organizationId={organizationId}>
          <CustomersTable
            key={organizationId}
            onAdd={canManageCustomers ? () => setCreating(true) : undefined}
            onClearSearch={() => {
              void navigate({
                search: (previous) => ({ ...previous, page: 1, search: "" }),
              });
            }}
            onViewChange={showView}
            organizationId={organizationId}
            search={search}
            showNoTeamView={canManageTeams && (teams?.length ?? 0) > 0}
            view={customerViewOf(search)}
          />
        </CustomersRowDialogsProvider>
      </div>
    </div>
  );
}

type CustomersCountProps = {
  organizationId: string;
  search: CustomerListSearch;
};

/** "4 customers", "1 archived customer", "2 customers · no team". */
function CustomersCount({ organizationId, search }: CustomersCountProps) {
  const { data } = useQuery(
    customersQueries.list(organizationId, toCustomerListQuery(search))
  );

  if (!data) {
    return null;
  }

  const { total } = data.meta;
  const archived = search.status === "archived" ? "archived " : "";

  const customers =
    total === 1 ? `1 ${archived}customer` : `${total} ${archived}customers`;

  return search.withoutTeam && search.status === "active"
    ? `${customers} · no team`
    : customers;
}
