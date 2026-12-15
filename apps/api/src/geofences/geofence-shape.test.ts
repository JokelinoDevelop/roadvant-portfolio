import { geofenceShapeSchema } from "@roadvant/shared/geofence";
import { describe, expect, it } from "vitest";

const square = [
  [21.4, 41.99],
  [21.401, 41.99],
  [21.401, 41.991],
  [21.4, 41.991],
  [21.4, 41.99],
];

describe("geofence shape schema", () => {
  it("accepts a closed outline and a bounded circle", () => {
    expect(
      geofenceShapeSchema.safeParse({
        kind: "outline",
        outline: { type: "Polygon", coordinates: [square] },
      }).success
    ).toBeTruthy();

    expect(
      geofenceShapeSchema.safeParse({ kind: "circle", radiusMeters: 150 })
        .success
    ).toBeTruthy();
  });

  it("rejects an outline that does not end where it starts", () => {
    expect(
      geofenceShapeSchema.safeParse({
        kind: "outline",
        outline: { type: "Polygon", coordinates: [square.slice(0, 4)] },
      }).success
    ).toBeFalsy();
  });

  it("rejects a circle too small to catch a parked truck or too large for a facility", () => {
    expect(
      geofenceShapeSchema.safeParse({ kind: "circle", radiusMeters: 10 })
        .success
    ).toBeFalsy();

    expect(
      geofenceShapeSchema.safeParse({ kind: "circle", radiusMeters: 50_000 })
        .success
    ).toBeFalsy();
  });

  it("rejects positions outside the globe and outlines with holes", () => {
    expect(
      geofenceShapeSchema.safeParse({
        kind: "outline",
        outline: {
          type: "Polygon",
          coordinates: [square.map(([lng, lat]) => [lng, (lat ?? 0) + 90])],
        },
      }).success
    ).toBeFalsy();

    expect(
      geofenceShapeSchema.safeParse({
        kind: "outline",
        outline: { type: "Polygon", coordinates: [square, square] },
      }).success
    ).toBeFalsy();
  });
});
