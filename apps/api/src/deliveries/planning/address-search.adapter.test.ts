import { describe, expect, it } from "vitest";

import { fromNominatimPlace } from "./address-search.adapter";

describe(fromNominatimPlace, () => {
  it("names a business by itself and fills the stop's address and local zone", () => {
    expect(
      fromNominatimPlace({
        lat: 41.5068,
        lon: -88.1003,
        name: "Lakeshore Paper",
        display_name: "Lakeshore Paper, 720, Logistics Drive, Joliet, Illinois",
        address: {
          house_number: "720",
          road: "Logistics Drive",
          town: "Joliet",
          state: "Illinois",
          postcode: "60436",
          country: "United States",
        },
      })
    ).toStrictEqual({
      name: "Lakeshore Paper",
      street: "720 Logistics Drive",
      city: "Joliet",
      region: "Illinois",
      postalCode: "60436",
      country: "United States",
      timeZone: "America/Chicago",
      latitude: 41.5068,
      longitude: -88.1003,
    });
  });

  it("names a bare address by its street, and a city by its first part", () => {
    expect(
      fromNominatimPlace({
        lat: 33.749,
        lon: -84.388,
        name: "",
        display_name: "1 Main Street, Atlanta, Georgia",
        address: { house_number: "1", road: "Main Street", city: "Atlanta" },
      })
    ).toMatchObject({
      name: "1 Main Street",
      street: "1 Main Street",
      timeZone: "America/New_York",
    });

    expect(
      fromNominatimPlace({
        lat: 33.749,
        lon: -84.388,
        name: null,
        display_name: "Atlanta, Fulton County, Georgia",
        address: { city: "Atlanta", state: "Georgia" },
      })
    ).toMatchObject({ name: "Atlanta", street: null, city: "Atlanta" });
  });
});
