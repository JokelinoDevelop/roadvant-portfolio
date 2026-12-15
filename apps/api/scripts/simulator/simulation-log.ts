import type { DriverToPlay } from "./driver-api";
import { formatElapsed } from "./sim-clock";
import type { SimClock } from "./sim-clock";

const timeFormat = new Intl.DateTimeFormat("en-US", {
  timeZone: "UTC",
  weekday: "short",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/**
 * The console log: one line per event (elapsed and simulated time, driver,
 * load, what happened) and counters for the summary. Never given passwords,
 * cookies or tokens.
 */
export class SimulationLog {
  readonly #clock: SimClock;
  readonly #counts = new Map<string, number>();
  readonly #errors = new Map<string, number>();

  constructor(clock: SimClock) {
    this.#clock = clock;
  }

  #line(minute: number, who: string, load: string, text: string) {
    const simTime = `${timeFormat.format(this.#clock.simAt(minute))} UTC`;

    console.log(
      `${formatElapsed(minute)}  ${simTime}  ${who.padEnd(18)} ${load.padEnd(10)} ${text}`
    );
  }

  info(minute: number, text: string) {
    this.#line(minute, "simulator", "", text);
  }

  event(
    minute: number,
    driver: DriverToPlay,
    load: { loadNumber: string } | undefined,
    text: string
  ) {
    this.#line(minute, driver.name, load?.loadNumber ?? "", text);
  }

  error(
    minute: number,
    driver: DriverToPlay,
    load: { loadNumber: string } | undefined,
    status: number | string,
    message: string
  ) {
    const key = `${status} ${message}`;
    this.#errors.set(key, (this.#errors.get(key) ?? 0) + 1);

    this.event(
      minute,
      driver,
      load,
      `API error ${status}: ${message}; reloading`
    );
  }

  count(name: string, amount = 1) {
    this.#counts.set(name, (this.#counts.get(name) ?? 0) + amount);
  }

  summary() {
    const lines = ["", "Summary"];

    for (const [name, total] of this.#counts) {
      lines.push(`  ${name}: ${total}`);
    }

    lines.push(
      this.#errors.size === 0 ? "  API errors: none" : "  API errors:"
    );

    for (const [key, total] of this.#errors) {
      lines.push(`    ${total} × ${key}`);
    }

    console.log(lines.join("\n"));
  }
}
