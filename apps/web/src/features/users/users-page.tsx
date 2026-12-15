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

import { CreateUserDialog } from "./create-user/create-user-dialog";
import { toUsersListQuery } from "./shared/user-filters";
import { UsersFilterMenu } from "./table/users-filters";
import { UsersRowDialogsProvider } from "./table/users-row-dialogs";
import { UsersTable } from "./table/users-table";
import { usersQueries } from "./users.queries";

/** Every account on the platform, for platform admins. */
export function UsersPage() {
  const [creating, setCreating] = useState(false);

  return (
    <div className={listPageClasses.page}>
      <TopBar />
      <CreateUserDialog onOpenChange={setCreating} open={creating} />
      <div className={listPageClasses.body}>
        <ListPageHeader
          eyebrow={
            <PlatformEyebrow>
              <UsersCount />
            </PlatformEyebrow>
          }
          title="Users"
        >
          <TableSearch
            className="sm:w-80"
            placeholder="Filter by name or email…"
          />
          <UsersFilterMenu />
          <Button onClick={() => setCreating(true)} type="button">
            <Plus aria-hidden="true" />
            Add user
          </Button>
        </ListPageHeader>
        <UsersRowDialogsProvider>
          <UsersTable onAdd={() => setCreating(true)} />
        </UsersRowDialogsProvider>
      </div>
    </div>
  );
}

const countNouns = {
  active: "active",
  admins: "admin",
  banned: "banned",
  unverified: "unverified",
} as const;

/** "6 users", "1 banned user": the open tab's total. */
function UsersCount() {
  const search = useSearch({ from: "/_protected/users/" });
  const { data } = useQuery(usersQueries.list(toUsersListQuery(search)));

  if (!data) {
    return null;
  }

  const { total } = data.meta;
  const group = search.view === "all" ? "" : `${countNouns[search.view]} `;

  return total === 1 ? `1 ${group}user` : `${total} ${group}users`;
}
