import {
  ApiError,
  Deliveries,
  DriverCheckIns,
  DriverDeliveries,
  DriverMessages,
  DriverProof,
  DriverRequests,
  DriverTracking,
} from "@roadvant/api-client";
import { PROOF_FILE_CONTENT_TYPE } from "@roadvant/shared/proof-of-delivery";
import { z } from "zod";

/**
 * Every request carries the session cookie by hand, the way the phone's Expo
 * auth client does: the generated client is shared, and the cookie names a
 * domain the simulator does not call through.
 */
type CookieHeaders = { cookie: string };

/** Better Auth's routes are not in the generated client. */
const AUTH_HEADERS = {
  "content-type": "application/json",
  // The phone's origin (its app scheme); Better Auth refuses cookie-authenticated
  // posts without a trusted origin.
  "expo-origin": "roadvant://",
};

const SESSION_COOKIE = "better-auth.session_token";

/** The last non-empty session cookie a response sets, as `name=value`. */
function sessionCookieFrom(response: Response): string | null {
  const cookies = response.headers
    .getSetCookie()
    .map((header) => header.split(";")[0] ?? "")
    .filter(
      (pair) => pair.startsWith(`${SESSION_COOKIE}=`) && !pair.endsWith("=")
    );

  return cookies.at(-1) ?? null;
}

/** What the simulator posts to Better Auth: a sign-in or an impersonation. */
type AuthRequestBody =
  | { email: string; password: string; rememberMe: boolean }
  | { userId: string };

function authPost(
  api: string,
  path: string,
  body: AuthRequestBody,
  cookie: string | null = null
) {
  const headers = cookie ? { ...AUTH_HEADERS, cookie } : AUTH_HEADERS;

  return fetch(new URL(`/api/auth${path}`, api), {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
}

const userListSchema = z.object({
  users: z.array(z.object({ id: z.string(), email: z.string() })),
});

/** Signs in with email and password like the phone; null when refused. */
export async function signInWithPassword(
  api: string,
  email: string,
  password: string
): Promise<string | null> {
  const response = await authPost(api, "/sign-in/email", {
    email,
    password,
    rememberMe: true,
  });

  if (response.status === 401) {
    return null;
  }

  if (!response.ok) {
    throw new ApiError(`Sign-in failed for ${email}`, response.status);
  }

  return sessionCookieFrom(response);
}

/**
 * Opens a session for a driver who has no password (the seed's fleet drivers)
 * through Better Auth's admin impersonation, signed in as the admin.
 */
export async function impersonateUser(
  api: string,
  adminCookie: string,
  userId: string
): Promise<string> {
  const response = await authPost(
    api,
    "/admin/impersonate-user",
    { userId },
    adminCookie
  );

  const cookie = response.ok ? sessionCookieFrom(response) : null;

  if (!cookie) {
    throw new ApiError("Admin impersonation failed", response.status);
  }

  return cookie;
}

export async function findUserIdByEmail(
  api: string,
  adminCookie: string,
  email: string
): Promise<string | null> {
  const url = new URL("/api/auth/admin/list-users", api);
  url.searchParams.set("searchField", "email");
  url.searchParams.set("searchOperator", "contains");
  url.searchParams.set("searchValue", email);

  const response = await fetch(url, { headers: { cookie: adminCookie } });

  if (!response.ok) {
    throw new ApiError("Admin user lookup failed", response.status);
  }

  const { users } = userListSchema.parse(await response.json());

  return users.find((user) => user.email === email)?.id ?? null;
}

export type DriverToPlay = { email: string; name: string };

/**
 * The drivers of the dispatcher's organization who hold a load or an offer
 * right now, read from the deliveries list like the dispatch board.
 */
export async function discoverDrivers(
  dispatcherCookie: string
): Promise<DriverToPlay[]> {
  const drivers = new Map<string, DriverToPlay>();

  for (const status of ["active", "awaiting_driver"] as const) {
    for (let page = 1, pageCount = 1; page <= pageCount; page += 1) {
      // oxlint-disable-next-line no-await-in-loop -- Pages are read in order.
      const { data } = await Deliveries.list({
        headers: { cookie: dispatcherCookie },
        query: { status, page, pageSize: 100 },
        throwOnError: true,
      });

      ({ pageCount } = data.meta);

      for (const delivery of data.data) {
        const { currentRequest: request } = delivery;

        if (
          request &&
          !request.expired &&
          (request.state === "accepted" || request.state === "pending")
        ) {
          drivers.set(request.email, {
            email: request.email,
            // A pending offer names no account yet; keep a name another load gave.
            name:
              request.driverName ??
              request.rosterDriverName ??
              drivers.get(request.email)?.name ??
              request.email,
          });
        }
      }
    }
  }

  return [...drivers.values()].toSorted((a, b) =>
    a.email.localeCompare(b.email)
  );
}

/** A tiny valid JPEG standing in for a proof photo. */
const PROOF_PHOTO = Buffer.from(
  "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AVN//2Q==",
  "base64"
);

/**
 * One driver's phone talking to the API through the generated client. A 401
 * (an expired session) signs in again once and repeats the call.
 */
export class DriverApi {
  readonly #renewSession: () => Promise<string>;
  #cookie: string;

  constructor(cookie: string, renewSession: () => Promise<string>) {
    this.#cookie = cookie;
    this.#renewSession = renewSession;
  }

  async #call<T>(send: (headers: CookieHeaders) => Promise<T>): Promise<T> {
    try {
      return await send({ cookie: this.#cookie });
    } catch (error) {
      if (!(error instanceof ApiError && error.status === 401)) {
        throw error;
      }

      this.#cookie = await this.#renewSession();

      return send({ cookie: this.#cookie });
    }
  }

  async pendingRequests() {
    const { data } = await this.#call((headers) =>
      DriverRequests.list({
        headers,
        query: { view: "requests", pageSize: 100 },
        throwOnError: true,
      })
    );

    return data.data;
  }

  async activeDeliveries() {
    const { data } = await this.#call((headers) =>
      DriverDeliveries.list({
        headers,
        query: { view: "active", pageSize: 100 },
        throwOnError: true,
      })
    );

    return data.data;
  }

  async delivery(requestId: string) {
    const { data } = await this.#call((headers) =>
      DriverDeliveries.get({ headers, path: { requestId }, throwOnError: true })
    );

    return data;
  }

  /** The latest recorded point of the driver's own trail on this load. */
  async lastPosition(requestId: string) {
    const { data } = await this.#call((headers) =>
      DriverDeliveries.path({
        headers,
        path: { requestId },
        throwOnError: true,
      })
    );

    return data.data.at(-1) ?? null;
  }

  async markSeen(requestId: string) {
    await this.#call((headers) =>
      DriverRequests.markSeen({
        headers,
        path: { requestId },
        throwOnError: true,
      })
    );
  }

  async decide(requestId: string, decision: "accept" | "decline") {
    await this.#call((headers) => {
      const options = {
        headers,
        path: { requestId },
        throwOnError: true as const,
      };

      return decision === "accept"
        ? DriverRequests.accept(options)
        : DriverRequests.decline(options);
    });
  }

  async currentSession() {
    const { data } = await this.#call((headers) =>
      DriverTracking.current({ headers, throwOnError: true })
    );

    return data.session;
  }

  async startSession(
    requestId: string,
    body: { sessionId: string; installationId: string; clientStartedAt: string }
  ) {
    const { data } = await this.#call((headers) =>
      DriverTracking.start({
        headers,
        path: { requestId },
        body,
        throwOnError: true,
      })
    );

    return data;
  }

  /** Closes the driver's open session from this phone, as a new phone does. */
  async recoverSession(
    sessionId: string,
    body: { commandId: string; installationId: string }
  ) {
    await this.#call((headers) =>
      DriverTracking.stop({
        headers,
        path: { sessionId },
        body: { ...body, reason: "device_recovery" },
        throwOnError: true,
      })
    );
  }

  async uploadPoints(
    sessionId: string,
    installationId: string,
    points: {
      sequence: number;
      clientCapturedAt: string;
      latitude: number;
      longitude: number;
      accuracy: number;
    }[]
  ) {
    const { data } = await this.#call((headers) =>
      DriverTracking.upload({
        headers,
        path: { sessionId },
        body: { installationId, points },
        throwOnError: true,
      })
    );

    return data;
  }

  async recordStop(
    requestId: string,
    stopId: string,
    milestone: "arrival" | "departure",
    commandId: string
  ) {
    await this.#call((headers) => {
      const options = {
        headers,
        path: { requestId, stopId },
        body: { commandId },
        throwOnError: true as const,
      };

      return milestone === "arrival"
        ? DriverDeliveries.arrival(options)
        : DriverDeliveries.departure(options);
    });
  }

  async complete(requestId: string, commandId: string) {
    await this.#call((headers) =>
      DriverDeliveries.complete({
        headers,
        path: { requestId },
        body: { commandId },
        throwOnError: true,
      })
    );
  }

  async sendMessage(requestId: string, body: string, idempotencyKey: string) {
    await this.#call((headers) =>
      DriverMessages.send({
        headers: { ...headers, "Idempotency-Key": idempotencyKey },
        path: { requestId },
        body: { body },
        throwOnError: true,
      })
    );
  }

  async openCheckIn(requestId: string) {
    const { data } = await this.#call((headers) =>
      DriverCheckIns.findOpen({
        headers,
        path: { requestId },
        throwOnError: true,
      })
    );

    return data.checkIn;
  }

  async answerCheckIn(
    requestId: string,
    checkInId: string,
    body: {
      commandId: string;
      answer: "on_my_way" | "at_stop_waiting";
      position: { latitude: number; longitude: number } | null;
    }
  ) {
    await this.#call((headers) =>
      DriverCheckIns.answer({
        headers,
        path: { requestId, checkInId },
        body: { ...body, delayMinutes: null, note: null },
        throwOnError: true,
      })
    );
  }

  /**
   * Uploads one proof photo the way the phone does: register the file, PUT it
   * to the short-lived storage link, then finalize. Returns false when the
   * storage link could not be reached, which leaves the file pending.
   */
  async uploadProofPhoto(
    requestId: string,
    stopId: string,
    fileId: string
  ): Promise<boolean> {
    const { data } = await this.#call((headers) =>
      DriverProof.requestUpload({
        headers,
        path: { requestId, stopId },
        body: {
          fileId,
          kind: "cargo_photo",
          contentType: PROOF_FILE_CONTENT_TYPE,
          byteSize: PROOF_PHOTO.byteLength,
        },
        throwOnError: true,
      })
    );

    if (data.upload) {
      const stored = await fetch(data.upload.url, {
        method: "PUT",
        headers: { "content-type": PROOF_FILE_CONTENT_TYPE },
        body: PROOF_PHOTO,
      }).catch(() => null);

      if (!stored?.ok) {
        return false;
      }
    }

    await this.#call((headers) =>
      DriverProof.finalize({
        headers,
        path: { requestId, fileId },
        body: {},
        throwOnError: true,
      })
    );

    return true;
  }

  async saveStopProof(
    requestId: string,
    stopId: string,
    body: { receiverName: string; capturedAt: string }
  ) {
    await this.#call((headers) =>
      DriverProof.saveStopProof({
        headers,
        path: { requestId, stopId },
        body: { ...body, outcome: "clean", sealNumber: null, note: null },
        throwOnError: true,
      })
    );
  }
}
