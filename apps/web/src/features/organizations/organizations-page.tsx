import { useQuery } from "@tanstack/react-query";
import { useSearch } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { useState } from "react";

import { listPageClasses } from "@/components/app/list-card";
import { ListPageHeader } from "@/components/app/list-page-header";
import { PlatformEyebrow } from "@/components/app/platform-eyebrow";
import { TopBar } from "@/components/app/top-bar";
import { TableSearch } from "@/components/table/table-search";
import { Button } from "@/components/ui/button";

import { CreateOrganizationDialog } from "./create-organization/create-organization-dialog";
import { organizationsQueries } from "./organizations.queries";
import { toOrganizationsListQuery } from "./shared/organization-list-search";
import { OrganizationsFilterMenu } from "./table/organizations-filters";
import { OrganizationsTable } from "./table/organizations-table";

/** Every organization on the platform, for platform admins. */
export function OrganizationsPage() {
  const [creating, setCreating] = useState(false);

  return (
    <div className={listPageClasses.page}>
      <TopBar />
      <CreateOrganizationDialog onOpenChange={setCreating} open={creating} />
      <div className={listPageClasses.body}>
        <ListPageHeader
          eyebrow={
            <PlatformEyebrow>
              <OrganizationsCount />
            </PlatformEyebrow>
          }
          title="Organizations"
        >
          <TableSearch
            className="sm:w-80"
            placeholder="Filter organizations…"
          />
          <OrganizationsFilterMenu />
          <Button onClick={() => setCreating(true)} type="button">
            <Plus aria-hidden="true" />
            Create organization
          </Button>
        </ListPageHeader>
        <OrganizationsTable onCreate={() => setCreating(true)} />
      </div>
    </div>
  );
}

/** "2 organizations", "1 being deleted": the open tab's total. */
function OrganizationsCount() {
  const search = useSearch({ from: "/_protected/organizations/" });

  const { data } = useQuery(
    organizationsQueries.list(toOrganizationsListQuery(search))
  );

  if (!data) {
    return null;
  }

  const { total } = data.meta;

  if (search.deleting) {
    return `${total} being deleted`;
  }

  return total === 1 ? "1 organization" : `${total} organizations`;
}
