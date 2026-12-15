import { networkInterfaces } from "node:os";
import { parseArgs } from "node:util";

import { z } from "zod";

import { BEHAVIOURS } from "./behaviours";

const optionsSchema = z.strictObject({
  api: z.url().default("http://localhost:3000"),
  speed: z.coerce.number().positive().max(600).default(60),
  drivers: z.coerce.number().int().positive().optional(),
  duration: z.coerce.number().positive().default(24),
  seed: z.coerce.number().int().nonnegative().default(1),
  scenario: z.enum(["mixed", ...BEHAVIOURS]).default("mixed"),
});

export type SimulatorOptions = z.infer<typeof optionsSchema>;

export const USAGE = `Usage: pnpm simulate [options]
  --api <url>          API to drive (default http://localhost:3000); local only
  --speed <n>          simulated minutes per real second (default 60)
  --drivers <n>        play only the first n drivers (default all)
  --duration <hours>   simulated hours to run (default 24)
  --seed <number>      repeatable run (default 1)
  --scenario <name>    mixed (default), ${BEHAVIOURS.join(", ")}`;

export function parseSimulatorOptions(args: string[]): SimulatorOptions {
  const { values } = parseArgs({
    args,
    options: {
      api: { type: "string" },
      speed: { type: "string" },
      drivers: { type: "string" },
      duration: { type: "string" },
      seed: { type: "string" },
      scenario: { type: "string" },
    },
    strict: true,
  });

  return optionsSchema.parse(values);
}

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);

/** True for this machine: loopback or one of its own network addresses. */
export function isLocalApi(api: string): boolean {
  const { hostname } = new URL(api);

  if (LOOPBACK_HOSTS.has(hostname)) {
    return true;
  }

  const ownAddresses = Object.values(networkInterfaces())
    .flat()
    .map((address) => address?.address);

  return ownAddresses.includes(hostname.replaceAll(/^\[|\]$/gu, ""));
}
