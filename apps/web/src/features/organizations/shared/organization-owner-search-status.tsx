import type { FindAllUsersResponseDtoOutput } from "@roadvant/api-client";
import type { UseQueryResult } from "@tanstack/react-query";

import { Button } from "@/components/ui/button";
import { CommandEmpty } from "@/components/ui/command";

type OrganizationOwnerSearchStatusProps = {
  query: UseQueryResult<FindAllUsersResponseDtoOutput>;
};

export function OrganizationOwnerSearchStatus({
  query,
}: OrganizationOwnerSearchStatusProps) {
  if (query.isError) {
    return (
      <div role="alert" className="space-y-2 p-3 text-sm">
        <p>
          {query.data
            ? "Couldn't refresh users. Showing the last results."
            : "Couldn't load users. Please try again."}
        </p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={query.isFetching}
          onClick={() => {
            void query.refetch();
          }}
        >
          Retry user search
        </Button>
      </div>
    );
  }

  return (
    <CommandEmpty>
      {query.isPending || query.isFetching ? "Searching..." : "No users found."}
    </CommandEmpty>
  );
}
