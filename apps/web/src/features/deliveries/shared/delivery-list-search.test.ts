import { describe, expect, it } from "vitest";

import { deliveryListSearchSchema } from "./delivery-list-search";

describe("delivery list URL state", () => {
  it("defaults search, status, page, and page size", () => {
    expect(deliveryListSearchSchema.parse({})).toStrictEqual({
      page: 1,
      pageSize: 50,
      search: "",
    });
  });

  it("coerces valid URL values and falls back from unsupported pagination, view or layout", () => {
    expect(
      deliveryListSearchSchema.parse({
        page: "4",
        pageSize: "25",
        search: "LOAD-42",
        status: "active",
      })
    ).toStrictEqual({
      page: 4,
      pageSize: 25,
      search: "LOAD-42",
      status: "active",
    });

    // A mistyped or stale URL opens the default list instead of an error page.
    const fallback = deliveryListSearchSchema.parse({
      page: "0",
      pageSize: "99",
      status: "drafts",
      layout: "grid",
    });

    expect(fallback).toMatchObject({ page: 1, pageSize: 50, search: "" });
    expect(fallback.status).toBeUndefined();
    expect(fallback.layout).toBeUndefined();
  });

  it("keeps a carrier filter and drops a malformed one instead of failing the page", () => {
    const carrierId = "33333333-3333-4333-8333-333333333333";

    expect(deliveryListSearchSchema.parse({ carrierId }).carrierId).toBe(
      carrierId
    );

    expect(
      deliveryListSearchSchema.parse({ carrierId: "not-a-carrier" }).carrierId
    ).toBeUndefined();
  });
});
