import { describe, expect, it } from "vitest";

import { notificationTarget, pushDataSchema } from "./notification-routing";

const REQUEST_ID = "00000000-0000-4000-8000-000000000001";

describe(notificationTarget, () => {
  it.each([
    ["driver_request_received", `/requests/${REQUEST_ID}`],
    ["driver_request_withdrawn", `/deliveries/${REQUEST_ID}`],
    ["driver_stops_changed", `/deliveries/${REQUEST_ID}`],
    ["driver_message_received", `/deliveries/${REQUEST_ID}/messages`],
    ["driver_check_in_requested", `/deliveries/${REQUEST_ID}`],
  ] as const)("opens %s at %s", (kind, path) => {
    expect(notificationTarget({ kind, requestId: REQUEST_ID }).path).toBe(path);
  });
});

describe("push data", () => {
  it.each([
    ["an unknown kind", { kind: "broker_thing", requestId: REQUEST_ID }],
    [
      "a malformed request id",
      { kind: "driver_stops_changed", requestId: "../x" },
    ],
    ["no data", undefined],
  ])("rejects %s, so the tap opens nothing", (_case, data) => {
    expect(pushDataSchema.safeParse(data).success).toBeFalsy();
  });
});
