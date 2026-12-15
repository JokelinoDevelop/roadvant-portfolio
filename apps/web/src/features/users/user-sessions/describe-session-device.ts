type SessionDevice = {
  /** "Chrome on Linux", "Safari on iOS". */
  label: string;
  kind: "desktop" | "phone";
};

// Ordered: Edge and Opera also say "Chrome", and Chrome also says "Safari".
const browsers: [pattern: RegExp, name: string][] = [
  [/Edg\//u, "Edge"],
  [/OPR\//u, "Opera"],
  [/Firefox\//u, "Firefox"],
  [/Chrome\//u, "Chrome"],
  [/Safari\//u, "Safari"],
];

// Ordered: Android also says "Linux", and an iPhone also says "Mac OS X".
const systems: [pattern: RegExp, name: string, kind: SessionDevice["kind"]][] =
  [
    [/Android/u, "Android", "phone"],
    [/iPhone|iPad|iOS/u, "iOS", "phone"],
    [/Windows/u, "Windows", "desktop"],
    [/Mac OS X|Macintosh/u, "macOS", "desktop"],
    [/Linux/u, "Linux", "desktop"],
  ];

/**
 * Names a session's device from its user agent, so an admin reads "Chrome on
 * Linux" instead of the raw string. An agent it cannot place is shown as is.
 */
export function describeSessionDevice(userAgent: string | null | undefined) {
  if (!userAgent) {
    return { kind: "desktop", label: "Unknown device" } satisfies SessionDevice;
  }

  const browser = browsers.find(([pattern]) => pattern.test(userAgent))?.[1];
  const system = systems.find(([pattern]) => pattern.test(userAgent));

  if (!(browser || system)) {
    return { kind: "desktop", label: userAgent } satisfies SessionDevice;
  }

  const [, systemName, kind] = system ?? [null, null, "desktop" as const];

  return {
    kind,
    label: [browser ?? "Browser", systemName].filter(Boolean).join(" on "),
  } satisfies SessionDevice;
}

// Unspecified or loopback only: `::ffff:203.0.113.7` is a real client.
const LOCAL_ADDRESS = /^(?:::1?|127(?:\.\d+){3}|(?:0{1,4}:){7}0{0,3}[01])$/u;

/** The session's address, unless it is the server talking to itself. */
export function describeSessionAddress(ipAddress: string | null | undefined) {
  if (!ipAddress || LOCAL_ADDRESS.test(ipAddress)) {
    return null;
  }

  return ipAddress;
}
