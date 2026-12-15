import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";

import { ApiError } from "@roadvant/api-client";

import type { Behaviour } from "./behaviours";
import type { DriverApi, DriverToPlay } from "./driver-api";
import { resumeTrip, stepTrip } from "./driver-trip";
import type { DriverTrip, SimLoad, SimStop, TripEffect } from "./driver-trip";
import type { Position } from "./lane-path";
import type { Random } from "./random";
import { stableUuid } from "./random";
import { MINUTE_MS, formatElapsed } from "./sim-clock";
import type { SimClock } from "./sim-clock";
import type { SimulationLog } from "./simulation-log";

/** The server accepts at most 500 points per upload, like the phone sends. */
const UPLOAD_BATCH_LIMIT = 500;
/** How often an idle driver looks for new work, in simulated minutes. */
const IDLE_POLL_MINUTES = 30;
/** How often the phone looks for a dispatcher's check-in request. */
const CHECK_IN_POLL_MINUTES = 15;
/** After an API failure the driver reloads the load from the server this much later. */
const RETRY_MINUTES = 5;
/** The API's longest throttle lockout. */
const THROTTLE_PAUSE_MS = 30_000;

/** Refusals that mean the offer is no longer there to decide: missing, changed, expired. */
const UNAVAILABLE_REQUEST_STATUSES = new Set([404, 409, 410]);

const RECEIVER_NAMES = [
  "J. Alvarez",
  "M. Chen",
  "R. Thompson",
  "S. Okafor",
  "D. Miller",
] as const;

type Delivery = Awaited<ReturnType<DriverApi["delivery"]>>;

type PendingDecision = {
  requestId: string;
  loadNumber: string;
  decideMinute: number;
};

type UploadPoint = {
  sequence: number;
  clientCapturedAt: string;
  latitude: number;
  longitude: number;
  accuracy: number;
};

export type SimulatedDriverContext = {
  driver: DriverToPlay;
  api: DriverApi;
  behaviour: Behaviour;
  random: Random;
  clock: SimClock;
  log: SimulationLog;
  /** This driver's phone; the same on every run so its session can be continued. */
  installationId: string;
  endMinute: number;
  signal: AbortSignal;
};

function toSimStop(stop: Delivery["stops"][number], clock: SimClock): SimStop {
  const minuteOf = (instant: string | null) =>
    instant === null
      ? null
      : (Date.parse(instant) - clock.startedAt.getTime()) / MINUTE_MS;

  return {
    id: stop.id,
    type: stop.type,
    position: stop.coordinates,
    appointmentMinute: minuteOf(stop.appointmentStart),
    windowEndMinute: minuteOf(stop.appointmentEnd ?? stop.appointmentStart),
    arrived: stop.arrivedAt !== null,
    departed: stop.departedAt !== null,
    label: [stop.city, stop.region].filter(Boolean).join(", ") || "stop",
  };
}

/** Waits, or returns early once the simulation is stopped. */
async function sleep(ms: number, signal: AbortSignal) {
  if (ms <= 0 || signal.aborted) {
    return;
  }

  try {
    await delay(ms, undefined, { signal });
  } catch (error) {
    // Stopping aborts the wait; anything else is a real failure.
    if (!signal.aborted) {
      throw error;
    }
  }
}

/**
 * One driver's phone over the simulated day: it finds the driver's offers
 * and loads through the API, decides offers, and plays each load's trip
 * minute by minute, turning the trip's effects into the calls the phone
 * makes. After any failure it reloads the load from the server, so a run can
 * also pick up where an earlier one stopped.
 */
export class SimulatedDriver {
  readonly #context: SimulatedDriverContext;
  #trip: DriverTrip | null = null;
  #decisions: PendingDecision[] = [];
  #seenRequestIds = new Set<string>();
  #session: { id: string; startedAtMs: number } | null = null;
  #heldPoints: UploadPoint[] = [];
  #lastCapturedMs = 0;
  #lastPosition: Position | null = null;
  #nextSyncMinute = 0;
  #idleLogged = false;
  #answerOnMyWay = false;

  constructor(context: SimulatedDriverContext) {
    this.#context = context;
  }

  async run(firstMinute: number) {
    const { clock, endMinute, signal } = this.#context;

    for (let minute = firstMinute; minute <= endMinute; minute += 1) {
      // oxlint-disable-next-line no-await-in-loop -- Minutes are played in order.
      await sleep(clock.realAt(minute).getTime() - Date.now(), signal);

      if (signal.aborted) {
        return;
      }

      try {
        // oxlint-disable-next-line no-await-in-loop -- Minutes are played in order.
        await this.#tick(minute);
      } catch (error) {
        const status = error instanceof ApiError ? error.status : "error";
        const message = error instanceof Error ? error.message : String(error);
        // oxlint-disable-next-line no-await-in-loop -- The pause belongs to this minute.
        await this.#recover(minute, status, message);
      }
    }
  }

  async #tick(minute: number) {
    if (!this.#trip && minute >= this.#nextSyncMinute) {
      await this.#sync(minute);
    }

    await this.#decideDue(minute);

    if (this.#trip) {
      const step = stepTrip(this.#trip, minute, this.#context.random);
      this.#trip = step.trip;

      for (const effect of step.effects) {
        // oxlint-disable-next-line no-await-in-loop -- The phone acts in order.
        await this.#apply(effect, minute);
      }

      await this.#answerCheckIn(minute);

      if (this.#trip?.phase.kind === "done") {
        this.#lastPosition = this.#trip.position;
        this.#trip = null;
        this.#nextSyncMinute = minute + 1;
      }
    }
  }

  /** Logs and counts a failure, then reloads everything from the server. */
  async #recover(minute: number, status: number | "error", message: string) {
    const { log, signal } = this.#context;

    log.error(minute, this.#context.driver, this.#trip?.load, status, message);

    this.#trip = null;
    this.#session = null;
    this.#heldPoints = [];
    this.#nextSyncMinute = minute + RETRY_MINUTES;

    if (status === 429) {
      await sleep(THROTTLE_PAUSE_MS, signal);
    }
  }

  #event(
    minute: number,
    load: SimLoad | { loadNumber: string } | undefined,
    text: string
  ) {
    this.#context.log.event(minute, this.#context.driver, load, text);
  }

  async #sync(minute: number) {
    const { api } = this.#context;

    await this.#scheduleDecisions(minute);

    const active = await api.activeDeliveries();

    const accepted = active.filter(
      (item) => item.state === "accepted" && item.deliveryStatus === "active"
    );

    // Finish a started load first, then the one that picks up soonest.
    const [next] = accepted.toSorted(
      (a, b) =>
        Number(b.startedAt !== null) - Number(a.startedAt !== null) ||
        (a.pickup?.appointmentStart ?? "").localeCompare(
          b.pickup?.appointmentStart ?? ""
        )
    );

    if (!next) {
      this.#nextSyncMinute = minute + IDLE_POLL_MINUTES;

      if (!this.#idleLogged) {
        this.#idleLogged = true;
        this.#event(minute, undefined, "has no load; waiting for a request");
      }

      return;
    }

    this.#idleLogged = false;
    await this.#takeLoad(next.id, minute);
  }

  async #takeLoad(requestId: string, minute: number) {
    const { api, behaviour, clock, random } = this.#context;
    const detail = await api.delivery(requestId);

    const load: SimLoad = {
      requestId,
      loadNumber: detail.delivery.loadNumber,
      stops: detail.stops
        .toSorted((a, b) => a.position - b.position)
        .map((stop) => toSimStop(stop, clock)),
      started: detail.startedAt !== null,
    };

    if (!load.stops[0]?.position) {
      this.#event(minute, load, "skipped: its first stop has no location");
      this.#nextSyncMinute = minute + IDLE_POLL_MINUTES;

      return;
    }

    const trail = load.started ? await api.lastPosition(requestId) : null;

    const lastPosition = trail
      ? { latitude: trail.latitude, longitude: trail.longitude }
      : this.#lastPosition;

    const trip = resumeTrip(load, behaviour, lastPosition, minute, random);
    this.#heldPoints = [];
    this.#event(minute, load, `takes the load (${describePhase(trip)})`);

    if (load.started) {
      await this.#ensureSession(load, minute);
    }

    this.#trip = trip;
  }

  async #scheduleDecisions(minute: number) {
    const { api, random } = this.#context;

    for (const request of await api.pendingRequests()) {
      if (
        this.#seenRequestIds.has(request.id) ||
        request.deliveryStatus !== "awaiting_driver"
      ) {
        continue;
      }

      this.#seenRequestIds.add(request.id);

      if (request.isUnseen) {
        // oxlint-disable-next-line no-await-in-loop -- One request at a time, like the phone.
        await api.markSeen(request.id);
      }

      this.#decisions.push({
        requestId: request.id,
        loadNumber: request.loadNumber,
        decideMinute: minute + random.int(5, 40),
      });

      this.#event(minute, request, "opens the request");
    }
  }

  async #decideDue(minute: number) {
    const { api, behaviour } = this.#context;
    const due = this.#decisions.filter((item) => item.decideMinute <= minute);

    this.#decisions = this.#decisions.filter(
      (item) => item.decideMinute > minute
    );

    for (const decision of due) {
      const choice = behaviour === "decliner" ? "decline" : "accept";

      try {
        // oxlint-disable-next-line no-await-in-loop -- One decision at a time, like the phone.
        await api.decide(decision.requestId, choice);
      } catch (error) {
        // Like the phone: an offer that lapsed, was withdrawn or changed meanwhile is gone.
        if (
          error instanceof ApiError &&
          UNAVAILABLE_REQUEST_STATUSES.has(error.status)
        ) {
          this.#context.log.count("requests gone before the decision");

          this.#event(
            minute,
            decision,
            `finds the request no longer available (${error.message})`
          );

          continue;
        }

        throw error;
      }

      this.#context.log.count(choice === "accept" ? "accepted" : "declined");

      this.#event(
        minute,
        decision,
        choice === "accept" ? "accepts the request" : "declines the request"
      );

      if (choice === "accept" && !this.#trip) {
        this.#nextSyncMinute = minute + 1;
      }
    }
  }

  /**
   * Makes sure this phone holds the driver's open session for the load. An
   * open session from another phone (the seed's) is closed the way a driver
   * on a new phone recovers it, then a new one starts.
   */
  async #ensureSession(load: SimLoad, minute: number) {
    const { api, installationId } = this.#context;
    const open = await api.currentSession();

    if (
      open &&
      open.requestId === load.requestId &&
      open.installationId === installationId
    ) {
      this.#session = {
        id: open.id,
        startedAtMs: Date.parse(open.clientStartedAt),
      };

      return;
    }

    if (open) {
      await api.recoverSession(open.id, {
        commandId: stableUuid("recover", open.id, installationId),
        installationId,
      });

      this.#event(
        minute,
        load,
        "closes the location session left on another phone"
      );
    }

    const startedAtMs = Math.max(Date.now(), this.#lastCapturedMs + 1);

    const started = await api.startSession(load.requestId, {
      sessionId: randomUUID(),
      installationId,
      clientStartedAt: new Date(startedAtMs).toISOString(),
    });

    this.#session = { id: started.id, startedAtMs };
    this.#event(minute, load, "starts sharing location");
  }

  async #apply(effect: TripEffect, minute: number) {
    const trip = this.#trip;

    if (!trip) {
      return;
    }

    const { load } = trip;

    switch (effect.kind) {
      case "start_tracking": {
        await this.#ensureSession(load, minute);
        break;
      }

      case "position": {
        await this.#recordPosition(effect.position, effect.deliver, minute);
        break;
      }

      case "arrive":
      case "depart": {
        await this.#recordStop(load, effect.stop, effect.kind, minute);
        break;
      }

      case "message": {
        await this.#context.api.sendMessage(
          load.requestId,
          effect.body,
          stableUuid("message", load.requestId, effect.body)
        );

        this.#context.log.count("messages");
        this.#event(minute, load, `messages dispatch: "${effect.body}"`);
        break;
      }

      case "proof": {
        await this.#saveProof(load, effect.stop, minute);
        break;
      }

      case "complete": {
        await this.#context.api.complete(
          load.requestId,
          stableUuid("complete", load.requestId)
        );

        this.#context.log.count("completed");
        this.#event(minute, load, "completes the load");
        this.#session = null;
        break;
      }

      case "note": {
        if (effect.text === "phone reports again") {
          this.#answerOnMyWay = true;
        }

        this.#event(minute, load, effect.text);
        break;
      }

      default: {
        effect satisfies never;
      }
    }
  }

  async #recordPosition(position: Position, deliver: boolean, minute: number) {
    const session = this.#session;

    if (!session) {
      return;
    }

    // A fix is taken now, never before the session began, each a moment after the last.
    const capturedMs = Math.max(
      this.#context.clock.realAt(minute).getTime(),
      session.startedAtMs,
      this.#lastCapturedMs + 1
    );

    this.#lastCapturedMs = capturedMs;

    this.#heldPoints.push({
      sequence: capturedMs,
      clientCapturedAt: new Date(capturedMs).toISOString(),
      latitude: Number(position.latitude.toFixed(6)),
      longitude: Number(position.longitude.toFixed(6)),
      accuracy: this.#context.random.int(4, 16),
    });

    if (deliver) {
      await this.#uploadHeldPoints(session.id);
    }
  }

  async #uploadHeldPoints(sessionId: string) {
    const { api, installationId, log } = this.#context;

    while (this.#heldPoints.length > 0) {
      const batch = this.#heldPoints.slice(0, UPLOAD_BATCH_LIMIT);
      // oxlint-disable-next-line no-await-in-loop -- Batches go one at a time, like the phone.
      const outcome = await api.uploadPoints(sessionId, installationId, batch);

      this.#heldPoints = this.#heldPoints.slice(batch.length);
      log.count("positions", outcome.acknowledged.length);

      for (const rejection of outcome.rejected) {
        log.count(`rejected point: ${rejection.code}`);
      }

      if (outcome.rejected.some(({ code }) => code === "after_cutoff")) {
        throw new Error("The server closed the location session");
      }
    }
  }

  async #recordStop(
    load: SimLoad,
    stop: SimStop,
    milestone: "arrive" | "depart",
    minute: number
  ) {
    await this.#context.api.recordStop(
      load.requestId,
      stop.id,
      milestone === "arrive" ? "arrival" : "departure",
      stableUuid(milestone, load.requestId, stop.id)
    );

    this.#context.log.count(milestone === "arrive" ? "arrivals" : "departures");

    const late =
      milestone === "arrive" &&
      stop.windowEndMinute !== null &&
      minute > stop.windowEndMinute
        ? ` (${Math.round(minute - stop.windowEndMinute)} min after the window)`
        : "";

    this.#event(
      minute,
      load,
      `${milestone === "arrive" ? "arrives at" : "departs"} ${stop.type} ${stop.label}${late}`
    );
  }

  async #saveProof(load: SimLoad, stop: SimStop, minute: number) {
    const { api, log, random } = this.#context;

    const uploaded = await api.uploadProofPhoto(
      load.requestId,
      stop.id,
      stableUuid("proof-photo", load.requestId, stop.id)
    );

    log.count("proofs");

    if (!uploaded) {
      log.count("proof photo skipped: storage unreachable");
    }

    await api.saveStopProof(load.requestId, stop.id, {
      receiverName: random.pick(RECEIVER_NAMES),
      capturedAt: new Date().toISOString(),
    });

    this.#event(
      minute,
      load,
      uploaded
        ? "saves proof of delivery with a photo"
        : "saves proof of delivery (photo not stored: object storage unreachable)"
    );
  }

  /**
   * Answers a dispatcher's check-in the way the phone offers it: only while
   * the truck stands at a stop, or right after a quiet phone comes back.
   */
  async #answerCheckIn(minute: number) {
    const trip = this.#trip;

    if (!trip?.load.started || minute % CHECK_IN_POLL_MINUTES !== 0) {
      return;
    }

    const stationary =
      trip.phase.kind === "reached" || trip.phase.kind === "dwelling";

    if (!(stationary || this.#answerOnMyWay) || trip.silentUntil !== null) {
      return;
    }

    const { api } = this.#context;
    const checkIn = await api.openCheckIn(trip.load.requestId);
    const answer = stationary ? "at_stop_waiting" : "on_my_way";
    this.#answerOnMyWay = false;

    if (!checkIn) {
      return;
    }

    await api.answerCheckIn(trip.load.requestId, checkIn.id, {
      commandId: stableUuid("check-in", checkIn.id),
      answer,
      position: trip.position,
    });

    this.#context.log.count("check-ins answered");

    this.#event(
      minute,
      trip.load,
      `answers the check-in: ${answer.replaceAll("_", " ")}`
    );
  }
}

function describePhase(trip: DriverTrip): string {
  const { phase, load } = trip;
  const stop = (index: number) => load.stops[index];

  switch (phase.kind) {
    case "waiting": {
      return `sets off at ${formatElapsed(phase.departMinute)} for ${stop(0)?.label}`;
    }

    case "driving": {
      return `driving to ${stop(phase.stopIndex)?.type} ${stop(phase.stopIndex)?.label}`;
    }

    case "reached":
    case "dwelling": {
      return `at ${stop(phase.stopIndex)?.type} ${stop(phase.stopIndex)?.label}`;
    }

    case "finishing":
    case "done": {
      return "every stop departed";
    }

    default: {
      return phase satisfies never;
    }
  }
}
