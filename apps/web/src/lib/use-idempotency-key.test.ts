import { renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { useIdempotencyKey } from "./use-idempotency-key";

// The production bugs this catches: a retried create posting a second record
// (a new key per attempt), an edited form being refused with 422 (an old key
// reused for new content), or a deliberate second create being replayed.
describe(useIdempotencyKey, () => {
  it("reuses the key when the same submission is sent again", () => {
    const { result } = renderHook(() => useIdempotencyKey());

    const first = result.current.headersFor({ name: "Acme" });
    const retry = result.current.headersFor({ name: "Acme" });

    expect(retry).toStrictEqual(first);
  });

  it("gives edited content a new key", () => {
    const { result } = renderHook(() => useIdempotencyKey());

    const first = result.current.headersFor({ name: "Acme" });
    const edited = result.current.headersFor({ name: "Acme Freight" });

    expect(edited["Idempotency-Key"]).not.toBe(first["Idempotency-Key"]);
  });

  it("starts a new action after a success", () => {
    const { result } = renderHook(() => useIdempotencyKey());

    const first = result.current.headersFor({ name: "Acme" });
    result.current.forget({ name: "Acme" });
    const again = result.current.headersFor({ name: "Acme" });

    expect(again["Idempotency-Key"]).not.toBe(first["Idempotency-Key"]);
  });

  it("keeps the keys of other submissions when one succeeds", () => {
    const { result } = renderHook(() => useIdempotencyKey());

    const pending = result.current.headersFor({ name: "Globex" });
    result.current.headersFor({ name: "Acme" });
    result.current.forget({ name: "Acme" });

    expect(result.current.headersFor({ name: "Globex" })).toStrictEqual(
      pending
    );
  });
});
