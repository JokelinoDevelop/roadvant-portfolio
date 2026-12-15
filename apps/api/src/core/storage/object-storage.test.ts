import { describe, expect, it } from "vitest";

import { inlineContentDisposition } from "./object-storage";

describe("inline content disposition", () => {
  it("keeps quotes and backslashes out of the quoted fallback name", () => {
    expect(inlineContentDisposition('rate "con"\\final.pdf')).toBe(
      `inline; filename="rate confinal.pdf"; filename*=UTF-8''rate%20%22con%22%5Cfinal.pdf`
    );
  });

  it("encodes non-ASCII names exactly and falls back to a generic ASCII name", () => {
    expect(inlineContentDisposition("Фактура.pdf")).toBe(
      `inline; filename=".pdf"; filename*=UTF-8''%D0%A4%D0%B0%D0%BA%D1%82%D1%83%D1%80%D0%B0.pdf`
    );

    expect(inlineContentDisposition("Фактура")).toBe(
      `inline; filename="document"; filename*=UTF-8''%D0%A4%D0%B0%D0%BA%D1%82%D1%83%D1%80%D0%B0`
    );
  });
});
