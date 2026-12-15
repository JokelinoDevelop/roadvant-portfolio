import { useQueryClient } from "@tanstack/react-query";
import { act, cleanup, renderHook } from "@testing-library/react";
import type { PropsWithChildren } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { SessionQueryProvider } from "./session-query-provider";

let sessionId: string | null = "first";
function Wrapper({ children }: PropsWithChildren) {
  return (
    <SessionQueryProvider sessionId={sessionId}>
      {children}
    </SessionQueryProvider>
  );
}

describe("session query isolation", () => {
  afterEach(() => {
    cleanup();
    sessionId = "first";
  });

  it("isolates late reads and writes after account replacement", async () => {
    const { result, rerender } = renderHook(useQueryClient, {
      wrapper: Wrapper,
    });

    const first = result.current;
    first.setQueryData(["driver", "first-user"], "private load");
    const read = Promise.withResolvers<string>();
    const write = Promise.withResolvers<null>();

    const lateRead = first
      .fetchQuery({ queryKey: ["late-read"], queryFn: () => read.promise })
      .catch(() => {});

    const mutation = first.getMutationCache().build(first, {
      mutationFn: () => write.promise,
      onSuccess: () => {
        first.setQueryData(["late-write"], "private result");
      },
    });

    // oxlint-disable-next-line unicorn/no-useless-undefined -- Mutation.execute requires the variables argument.
    const lateWrite = mutation.execute(undefined);

    await act(async () => {
      await Promise.resolve();
    });

    sessionId = "second";
    rerender();
    expect(result.current).not.toBe(first);
    expect(first.getQueryCache().getAll()).toHaveLength(0);
    expect(first.getMutationCache().getAll()).toHaveLength(0);

    await act(async () => {
      read.resolve("private result");
      write.resolve(null);
      await Promise.all([lateRead, lateWrite]);
    });

    expect(result.current.getQueryCache().getAll()).toHaveLength(0);
    expect(result.current.getMutationCache().getAll()).toHaveLength(0);
  });

  it("clears protected caches on sign-out or session expiration", () => {
    const { result, rerender } = renderHook(useQueryClient, {
      wrapper: Wrapper,
    });

    const first = result.current;
    first.setQueryData(["driver", "first-user"], "private load");
    sessionId = null;
    rerender();
    expect(first.getQueryCache().getAll()).toHaveLength(0);
    expect(result.current.getQueryCache().getAll()).toHaveLength(0);
  });
});
