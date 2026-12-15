import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { organizationTimeZoneClient } from "@/features/organizations/test-utils/organization-time-zone-client";

import { OrganizationDate, OrganizationDateTime } from "./organization-time";

const INSTANT = "2026-11-08T05:30:00.000Z";

describe("record times", () => {
  it("reads a record's time in the organization's zone, labelled with it", () => {
    render(
      <QueryClientProvider
        client={organizationTimeZoneClient("America/Chicago")}
      >
        <OrganizationDateTime value={INSTANT} />
      </QueryClientProvider>
    );

    // 05:30 UTC is still the evening before in Chicago.
    expect(screen.getByText("Nov 7, 2026, 11:30 PM CST")).toHaveAttribute(
      "datetime",
      INSTANT
    );
  });

  it("puts a record on the organization's calendar day", () => {
    render(
      <QueryClientProvider client={organizationTimeZoneClient("Asia/Tokyo")}>
        <OrganizationDate value={INSTANT} />
      </QueryClientProvider>
    );

    expect(screen.getByText("Nov 8, 2026")).toHaveAttribute(
      "title",
      "Nov 8, 2026, 2:30 PM GMT+9"
    );
  });
});
