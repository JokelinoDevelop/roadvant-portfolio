import { configureApiClient } from "@roadvant/api-client";

import { assertSeedAllowed } from "@/core/database/seed/config";
import { env } from "@/env";

import { behaviourFor } from "./behaviours";
import {
  DriverApi,
  discoverDrivers,
  findUserIdByEmail,
  impersonateUser,
  signInWithPassword,
} from "./driver-api";
import type { DriverToPlay } from "./driver-api";
import { createRandom, hashText, stableUuid } from "./random";
import { createSimClock } from "./sim-clock";
import { SimulatedDriver } from "./simulated-driver";
import { SimulationLog } from "./simulation-log";
import { USAGE, isLocalApi, parseSimulatorOptions } from "./simulator-options";

/** The seed's dispatcher (docs/seed-data.md): sees every customer, so every truck. */
const DISPATCHER_EMAIL = "sophie.turner@cedarridge.test";

function readOptions() {
  try {
    return parseSimulatorOptions(
      process.argv.slice(2).filter((arg) => arg !== "--")
    );
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    console.error(USAGE);
    process.exit(1);
  }
}

/**
 * Opens a driver's session the way their account allows: the seed password
 * for the walkthrough drivers, admin impersonation for the fleet drivers who
 * have none. Returns null for an address with no account.
 */
function sessionOpener(api: string, driver: DriverToPlay, password: string) {
  let adminCookie: string | null = null;

  return async (): Promise<string | null> => {
    const cookie = await signInWithPassword(api, driver.email, password);

    if (cookie) {
      return cookie;
    }

    adminCookie ??= await signInWithPassword(
      api,
      env.ADMIN_EMAIL,
      env.ADMIN_PASSWORD
    );

    if (!adminCookie) {
      throw new Error("The admin account could not sign in");
    }

    const userId = await findUserIdByEmail(api, adminCookie, driver.email);

    return userId ? impersonateUser(api, adminCookie, userId) : null;
  };
}

async function main() {
  const options = readOptions();

  if (!isLocalApi(options.api)) {
    throw new Error(
      `Refusing to simulate against ${options.api}: only this machine's API`
    );
  }

  const password = assertSeedAllowed({
    nodeEnv: env.NODE_ENV,
    postgresSeeding: env.POSTGRES_SEEDING,
    demoPassword: env.SEED_DEMO_PASSWORD,
  });

  configureApiClient({ baseUrl: options.api, credentials: "omit" });

  const clock = createSimClock(new Date(), options.speed);
  const log = new SimulationLog(clock);
  const endMinute = Math.round(options.duration * 60);

  const dispatcherCookie = await signInWithPassword(
    options.api,
    DISPATCHER_EMAIL,
    password
  );

  if (!dispatcherCookie) {
    throw new Error(`${DISPATCHER_EMAIL} could not sign in; run pnpm db:seed`);
  }

  const discovered = await discoverDrivers(dispatcherCookie);
  const drivers = discovered.slice(0, options.drivers ?? discovered.length);

  log.info(
    0,
    `${drivers.length} drivers, ${options.duration} h at ${options.speed}× (seed ${options.seed}, ${options.scenario})`
  );

  const controller = new AbortController();

  process.once("SIGINT", () => {
    log.info(clock.minuteAt(new Date()), "stopping; run again to continue");
    controller.abort();
  });

  const players: SimulatedDriver[] = [];

  for (const driver of drivers) {
    const openSession = sessionOpener(options.api, driver, password);
    // oxlint-disable-next-line no-await-in-loop -- Sign-ins go one at a time.
    const cookie = await openSession();

    const driverRandom = createRandom(
      hashText(`${options.seed}:${driver.email}`)
    );

    const behaviour = behaviourFor(options.scenario, driverRandom);

    if (!cookie) {
      log.event(0, driver, undefined, "skipped: no account to sign in with");
      continue;
    }

    log.event(0, driver, undefined, `signs in (${behaviour})`);

    const renew = async () => {
      const renewed = await openSession();

      if (!renewed) {
        throw new Error(`${driver.email} can no longer sign in`);
      }

      return renewed;
    };

    players.push(
      new SimulatedDriver({
        driver,
        api: new DriverApi(cookie, renew),
        behaviour,
        random: driverRandom,
        clock,
        log,
        installationId: stableUuid("roadvant-simulator", driver.email),
        endMinute,
        signal: controller.signal,
      })
    );
  }

  const firstMinute = clock.minuteAt(new Date()) + 1;
  await Promise.all(players.map((player) => player.run(firstMinute)));

  log.summary();
}

async function runCli() {
  try {
    await main();
  } catch (error) {
    process.exitCode = 1;
    console.error(error instanceof Error ? error.message : error);
  }
}

void runCli();
