import { client, configureApiClient } from "@roadvant/api-client";
import { Platform } from "react-native";

import { authClient } from "./auth-client";
import { apiUrl } from "./env";

const native = Platform.OS !== "web";
const requestSessions = new WeakMap<Request, string | undefined>();

configureApiClient({
  baseUrl: apiUrl ?? "",
  credentials: native ? "omit" : "include",
});

// oxlint-disable-next-line promise/prefer-await-to-callbacks, oxc/no-async-endpoint-handlers -- SDK interceptor; not an Express handler.
client.interceptors.request.use(async (request) => {
  requestSessions.set(
    request,
    authClient.$store.atoms.session.get().data?.session.id
  );

  if (native) {
    const cookie = await authClient.getCookie();
    request.headers.delete("cookie");

    if (cookie) {
      request.headers.set("cookie", cookie);
    }
  }

  return request;
});

// oxlint-disable-next-line promise/prefer-await-to-callbacks -- The generated SDK exposes interceptor callbacks.
client.interceptors.error.use(async (error, apiResponse, request) => {
  const session = authClient.$store.atoms.session.get();

  if (
    apiResponse?.status === 401 &&
    request &&
    session.data &&
    requestSessions.get(request) === session.data.session.id
  ) {
    await session.refetch({ query: { disableCookieCache: true } });
  }

  return error;
});
