import type { ISortDirection } from "@roadvant/shared";
import { useNavigate, useSearch } from "@tanstack/react-router";

import { countActiveFilters } from "../shared/user-filters";
import {
  defaultSortDirection,
  defaultUserSortField,
} from "../shared/user-sort";
import type { IUserSortByField } from "../shared/user-sort";

export function useUsersControls() {
  const search = useSearch({ from: "/_protected/users/" });
  const navigate = useNavigate({ from: "/users/" });
  const activeCount = countActiveFilters(search);

  const isDefaultSort =
    search.sort === defaultSortDirection &&
    search.sortBy === defaultUserSortField;

  function clearFilters() {
    navigate({
      search: (prev) => ({
        ...prev,
        page: 1,
        createdFrom: undefined,
        createdTo: undefined,
      }),
    });
  }

  function resetSort() {
    navigate({
      search: (prev) => ({
        ...prev,
        page: 1,
        sort: defaultSortDirection,
        sortBy: defaultUserSortField,
      }),
    });
  }

  function updateSort(sortBy: IUserSortByField, sort: ISortDirection) {
    navigate({ search: (prev) => ({ ...prev, page: 1, sort, sortBy }) });
  }

  return {
    search,
    navigate,
    activeCount,
    isDefaultSort,
    clearFilters,
    resetSort,
    updateSort,
  };
}
