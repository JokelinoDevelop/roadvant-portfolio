import type { AnyFieldMeta } from "@tanstack/react-form";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { FieldErrors } from "./field-errors";

describe("field validation feedback", () => {
  it("shows only the first current validation message", () => {
    const { rerender } = render(
      <FieldErrors meta={createMeta(["First issue", "Second issue"])} />
    );

    expect(screen.getAllByRole("alert")).toHaveLength(1);
    expect(screen.getByRole("alert")).toHaveTextContent("First issue");
    expect(screen.getByRole("alert")).not.toHaveTextContent("-");

    rerender(<FieldErrors meta={createMeta(["Second issue"])} />);

    expect(screen.getByRole("alert")).toHaveTextContent("Second issue");
  });
});

function createMeta(errors: string[]) {
  return { errors, isTouched: true } as AnyFieldMeta;
}
