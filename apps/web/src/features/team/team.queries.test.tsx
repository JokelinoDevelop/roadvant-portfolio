import { OrganizationMembers } from "@roadvant/api-client";
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from "@tanstack/react-query";
import { cleanup, renderHook, waitFor } from "@testing-library/react";
import type { PropsWithChildren } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { teamKeys, teamQueries } from "./team.queries";

describe("team.queries", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("retains pagination placeholders only within the same organization", async () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    const rows = {
      data: [
        {
          id: "member-a",
          organizationId: "a",
          role: "dispatcher" as const,
          userId: "u",
          user: null,
          createdAt: "2026-10-29T00:00:00Z",
          teams: [],
          customerAccess: "all" as const,
        },
      ],
      meta: { total: 1, page: 1, pageCount: 2, pageSize: 10 },
    };

    vi.spyOn(OrganizationMembers, "list")
      .mockResolvedValueOnce({
        data: rows,
        request: new Request("https://api.test"),
        response: new Response(),
      })
      .mockReturnValue(Promise.withResolvers<never>().promise);

    function Wrapper({ children }: PropsWithChildren) {
      return (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      );
    }

    const { result, rerender } = renderHook(
      ({ org, page }) =>
        useQuery(teamQueries.listMembersOfActiveOrg(org, { page })),
      { initialProps: { org: "a", page: 1 }, wrapper: Wrapper }
    );

    await waitFor(() => expect(result.current.data).toStrictEqual(rows));
    rerender({ org: "a", page: 2 });
    expect(result.current.data).toStrictEqual(rows);
    rerender({ org: "b", page: 1 });
    expect(result.current.data).toBeUndefined();
    expect(result.current.isPending).toBeTruthy();

    expect(
      teamKeys.listMembers({ organizationId: "a" }).slice(0, 1)
    ).toStrictEqual(teamKeys.all);

    client.clear();
  });
});
