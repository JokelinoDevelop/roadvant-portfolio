import { ApiError } from "@roadvant/api-client";
import { QueryClient } from "@tanstack/react-query";

export function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      mutations: {
        // Offline actions fail at their boundary rather than being replayed on reconnect.
        networkMode: "always",
        retry: 0,
      },
      queries: {
        retry: (failureCount, error) =>
          !(
            error instanceof ApiError &&
            [400, 401, 403, 404, 422].includes(error.status)
          ) && failureCount < 2,
      },
    },
  });
}
