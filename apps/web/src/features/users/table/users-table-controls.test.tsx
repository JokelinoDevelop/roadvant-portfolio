import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

import { userFiltersSearchSchema } from "../shared/user-filters";
import { userSortFieldSchema } from "../shared/user-sort";
import { UsersActiveFilters, UsersFilterMenu } from "./users-filters";

async function renderControls(entry: string) {
  const root = createRootRoute();

  const protectedRoute = createRoute({
    getParentRoute: () => root,
    id: "_protected",
  });

  const route = createRoute({
    component: () => (
      <>
        <UsersFilterMenu />
        <UsersActiveFilters />
      </>
    ),
    getParentRoute: () => protectedRoute,
    path: "/users/",
    validateSearch: z.object({
      search: z.string().default(""),
      page: z.coerce.number().default(1),
      pageSize: z.coerce.number().default(10),
      sort: z.enum(["asc", "desc"]).default("asc"),
      sortBy: userSortFieldSchema.default("name"),
      ...userFiltersSearchSchema,
    }),
  });

  const router = createRouter({
    history: createMemoryHistory({ initialEntries: [entry] }),
    routeTree: root.addChildren([protectedRoute.addChildren([route])]),
  });

  render(<RouterProvider router={router} />);
  await router.load();

  return router;
}

describe("users table controls", () => {
  beforeEach(() => vi.spyOn(window, "scrollTo").mockImplementation(() => {}));
  afterEach(() => vi.restoreAllMocks());

  it("removes the joined filter and keeps the tab, search and sort", async () => {
    const router = await renderControls(
      "/users?view=banned&createdFrom=2026-10-01T00%3A00%3A00.000Z&createdTo=2026-10-31T23%3A59%3A59.999Z&search=alex&page=3&pageSize=25&sort=desc&sortBy=email"
    );

    await userEvent
      .setup()
      .click(
        await screen.findByRole("button", { name: "Remove joined filter" })
      );

    await waitFor(() =>
      expect(router.state.location.search).toMatchObject({
        page: 1,
        pageSize: 25,
        search: "alex",
        sort: "desc",
        sortBy: "email",
        view: "banned",
      })
    );

    expect(router.state.location.search).not.toHaveProperty("createdFrom");
    expect(router.state.location.search).not.toHaveProperty("createdTo");
  });
});
