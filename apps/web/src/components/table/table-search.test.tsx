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

import { TableSearch } from "./table-search";

describe("table search URL synchronization", () => {
  beforeEach(() => {
    vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  });

  afterEach(() => vi.restoreAllMocks());

  it("restores the input value when browser navigation changes the URL", async () => {
    const history = createMemoryHistory({
      initialEntries: ["/?search=original&page=3&pageSize=25&status=active"],
    });
    const rootRoute = createRootRoute();
    const searchRoute = createRoute({
      component: TableSearch,
      getParentRoute: () => rootRoute,
      path: "/",
      validateSearch: z.object({
        page: z.coerce.number().default(1),
        pageSize: z.coerce.number().default(10),
        search: z.string().default(""),
        status: z.enum(["all", "active"]).default("all"),
      }),
    });
    const router = createRouter({
      history,
      routeTree: rootRoute.addChildren([searchRoute]),
    });
    render(<RouterProvider router={router} />);
    await router.load();

    const input = screen.getByRole("searchbox", { name: "Search" });
    expect(input).toHaveValue("original");

    const user = userEvent.setup();
    await user.type(input, "-changed");
    await waitFor(() => {
      expect(router.state.location.search).toMatchObject({
        page: 1,
        pageSize: 25,
        search: "original-changed",
        status: "active",
      });
    });

    router.history.back();
    await waitFor(() => expect(input).toHaveValue("original"));
    expect(router.state.location.search).toMatchObject({
      page: 3,
      pageSize: 25,
      search: "original",
      status: "active",
    });

    await user.click(input);
    await user.keyboard("{Escape}");
    await waitFor(() =>
      expect(router.state.location.search).toMatchObject({
        page: 1,
        pageSize: 25,
        search: "",
        status: "active",
      })
    );
    expect(input).toHaveFocus();
    expect(input).toHaveValue("");
  });
});
