import { describe, expect, it } from "vitest";

import { defaultDeliverySort, deliverySortQuery } from "./delivery-list-sort";

describe(defaultDeliverySort, () => {
  it("orders time views by the next appointment, open loads by urgency and the rest by last change", () => {
    const views = [
      "today_pickups",
      "arriving",
      "ongoing",
      "unassigned",
      // On site has no appointment window of its own, so it keeps recency.
      "on_site",
      "history",
    ] as const;

    expect(views.map((view) => defaultDeliverySort(view))).toStrictEqual([
      "appointment_asc",
      "appointment_asc",
      "urgency",
      "urgency",
      "updated_desc",
      "updated_desc",
    ]);
  });

  it("runs a list narrowed to one day soonest first, whatever the view", () => {
    expect(defaultDeliverySort("ongoing", "2026-12-04")).toBe(
      "appointment_asc"
    );
  });
});

describe(deliverySortQuery, () => {
  it("maps each ordering to the API's field and direction", () => {
    expect(deliverySortQuery("appointment_desc")).toStrictEqual({
      sort: "desc",
      sortBy: "nextAppointment",
    });

    expect(deliverySortQuery("updated_asc")).toStrictEqual({
      sort: "asc",
      sortBy: "updatedAt",
    });
  });
});
