import { act, renderHook } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import { useTablePreferences } from "./use-table-preferences";

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

it("restores density and hidden columns independently per list and respects reset", () => {
  const customers = renderHook(() => useTablePreferences("customers"));
  act(() => {
    customers.result.current.density.onChange("compact");
    customers.result.current.setColumnVisibility({ Phone: false });
  });
  customers.unmount();

  const drivers = renderHook(() => useTablePreferences("drivers"));
  expect(drivers.result.current.density.value).toBe("comfortable");
  expect(drivers.result.current.columnVisibility).toEqual({});

  const restored = renderHook(() => useTablePreferences("customers"));
  expect(restored.result.current.density.value).toBe("compact");
  expect(restored.result.current.columnVisibility).toEqual({ Phone: false });
  act(() => {
    restored.result.current.density.onChange("comfortable");
    restored.result.current.setColumnVisibility({});
  });
  restored.unmount();

  const reset = renderHook(() => useTablePreferences("customers"));
  expect(reset.result.current.density.value).toBe("comfortable");
  expect(reset.result.current.columnVisibility).toEqual({});
});

it("keeps controls usable when browser storage is blocked", () => {
  vi.stubGlobal("localStorage", {
    getItem() {
      throw new Error("Storage blocked");
    },
    setItem() {
      throw new Error("Storage blocked");
    },
    removeItem() {
      throw new Error("Storage blocked");
    },
  });
  const { result } = renderHook(() => useTablePreferences("customers"));
  act(() => {
    result.current.density.onChange("compact");
    result.current.setColumnVisibility({ Phone: false });
  });
  expect(result.current.density.value).toBe("compact");
  expect(result.current.columnVisibility).toEqual({ Phone: false });
});
