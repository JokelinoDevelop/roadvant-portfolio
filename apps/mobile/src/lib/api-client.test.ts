import "./api-client";
import { client, DriverRequests } from "@roadvant/api-client";
import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({
  cookie: "session=first",
  sessionId: "first",
  refresh: vi.fn<() => Promise<void>>(),
}));

// oxlint-disable-next-line vitest/prefer-import-in-mock -- Only Platform.OS is needed; native internals cannot run in jsdom.
vi.mock("react-native", () => ({ Platform: { OS: "android" } }));

// oxlint-disable-next-line vitest/prefer-import-in-mock -- Mock only the external auth operations this test exercises.
vi.mock("@/lib/auth-client", () => ({
  authClient: {
    getCookie: () => Promise.resolve(auth.cookie),
    $store: {
      atoms: {
        session: {
          get: () => ({
            data: { session: { id: auth.sessionId } },
            refetch: auth.refresh,
          }),
        },
      },
    },
  },
}));

describe("native API session transport", () => {
  beforeEach(() => {
    auth.cookie = "session=first";
    auth.sessionId = "first";
    auth.refresh.mockReset();
  });

  it("forwards the current Expo cookie on every SDK request without a native cookie jar", async () => {
    const requests: Request[] = [];

    client.setConfig({
      baseUrl: "https://api.test",
      fetch: (request) => {
        if (!(request instanceof Request)) {
          throw new Error("Expected a Request");
        }

        requests.push(request);

        return Promise.resolve(Response.json({ data: [], meta: {} }));
      },
    });

    await DriverRequests.list();
    auth.cookie = "session=second";
    await DriverRequests.list();
    auth.cookie = "";
    await DriverRequests.list();

    expect(
      requests.map((request) => request.headers.get("cookie"))
    ).toStrictEqual(["session=first", "session=second", null]);

    expect(requests.map((request) => request.credentials)).toStrictEqual([
      "omit",
      "omit",
      "omit",
    ]);
  });

  it("revalidates an expired current session but ignores an earlier session's delayed 401", async () => {
    const response = Promise.withResolvers<Response>();
    const started = Promise.withResolvers<null>();

    client.setConfig({
      baseUrl: "https://api.test",
      fetch: () => {
        started.resolve(null);

        return response.promise;
      },
    });

    const pending = DriverRequests.list();
    await started.promise;
    auth.sessionId = "second";
    auth.cookie = "session=second";

    response.resolve(
      Response.json({ message: "Unauthorized" }, { status: 401 })
    );

    await pending;
    expect(auth.refresh).not.toHaveBeenCalled();

    client.setConfig({
      fetch: () =>
        Promise.resolve(
          Response.json({ message: "Unauthorized" }, { status: 401 })
        ),
    });

    await DriverRequests.list();

    expect(auth.refresh).toHaveBeenCalledWith({
      query: { disableCookieCache: true },
    });
  });
});
