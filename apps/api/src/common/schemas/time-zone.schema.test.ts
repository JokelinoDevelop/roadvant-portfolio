import { describe, expect, it } from "vitest";

import { ianaTimeZoneSchema } from "./time-zone.schema";

describe("IANA time zone schema", () => {
  it.each(["UTC", "America/Chicago", "Asia/Kolkata", "Europe/Kyiv"])(
    "accepts %s, whichever name the runtime lists for the zone",
    (timeZone) => {
      expect(ianaTimeZoneSchema.safeParse(timeZone).success).toBeTruthy();
    }
  );

  it.each(["+01:00", "Mars/Olympus_Mons", "", "Chicago"])(
    "rejects %j",
    (timeZone) => {
      expect(ianaTimeZoneSchema.safeParse(timeZone).success).toBeFalsy();
    }
  );
});
