import { describe, expect, it } from "vitest";

import {
  describeSessionAddress,
  describeSessionDevice,
} from "./describe-session-device";

const chromeOnLinux =
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36";

const edgeOnWindows =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36 Edg/141.0.0.0";

const safariOnIphone =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";

const chromeOnAndroid =
  "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Mobile Safari/537.36";

describe(describeSessionDevice, () => {
  it("names the browser that is really in use when agents overlap", () => {
    expect(describeSessionDevice(chromeOnLinux).label).toBe("Chrome on Linux");
    expect(describeSessionDevice(edgeOnWindows).label).toBe("Edge on Windows");
  });

  it("places phones that also name a desktop system", () => {
    expect(describeSessionDevice(safariOnIphone)).toStrictEqual({
      kind: "phone",
      label: "Safari on iOS",
    });

    expect(describeSessionDevice(chromeOnAndroid)).toStrictEqual({
      kind: "phone",
      label: "Chrome on Android",
    });
  });

  it("shows an agent it cannot place as is, and a missing one as unknown", () => {
    expect(describeSessionDevice("node").label).toBe("node");
    expect(describeSessionDevice(null).label).toBe("Unknown device");
  });
});

describe(describeSessionAddress, () => {
  it("hides addresses that only mean the server itself", () => {
    expect(
      describeSessionAddress("0000:0000:0000:0000:0000:0000:0000:0000")
    ).toBeNull();

    expect(describeSessionAddress("::1")).toBeNull();
    expect(describeSessionAddress("127.0.0.1")).toBeNull();
    expect(describeSessionAddress("100.123.182.53")).toBe("100.123.182.53");

    expect(describeSessionAddress("::ffff:203.0.113.7")).toBe(
      "::ffff:203.0.113.7"
    );
  });
});
