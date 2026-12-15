import type { ISortDirection } from "@roadvant/shared";
import { useNavigate, useSearch } from "@tanstack/react-router";

import {
  defaultOrganizationSortDirection,
  defaultOrganizationSortField,
  organizationSortDirectionLabel,
  organizationSortFieldItems,
} from "../shared/organization-list-search";
import type { IOrganizationSortByField } from "../shared/organization-list-search";

/** The list's order from the URL, shaped for the Display menu. */
export function useOrganizationsOrdering() {
  const search = useSearch({ from: "/_protected/organizations/" });
  const navigate = useNavigate({ from: "/organizations/" });

  function orderBy(sortBy: IOrganizationSortByField, sort: ISortDirection) {
    void navigate({
      search: (previous) => ({ ...previous, page: 1, sort, sortBy }),
    });
  }

  return {
    direction: search.sort,
    directionLabel: organizationSortDirectionLabel,
    field: search.sortBy,
    fields: organizationSortFieldItems,
    isDefault:
      search.sort === defaultOrganizationSortDirection &&
      search.sortBy === defaultOrganizationSortField,
    onChange: orderBy,
    onReset: () =>
      orderBy(defaultOrganizationSortField, defaultOrganizationSortDirection),
  };
}
