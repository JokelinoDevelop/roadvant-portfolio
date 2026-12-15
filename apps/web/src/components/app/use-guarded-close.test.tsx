import { act, renderHook } from "@testing-library/react";
import { expect, it } from "vitest";

import { useGuardedClose } from "./use-guarded-close";

it("blocks a close immediately when a save starts", () => {
  const { result } = renderHook(useGuardedClose);
  let closeResult: ReturnType<typeof result.current.requestClose> | undefined;

  act(() => {
    result.current.onPendingChange(true);
    closeResult = result.current.requestClose();
  });

  expect(closeResult).toBe("blocked");
});
