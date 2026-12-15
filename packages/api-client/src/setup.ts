import { toApiError } from "./api-error";
import { client } from "./generated/client.gen";

export type ConfigureApiClientOptions = {
  baseUrl: string;
  credentials?: RequestCredentials;
};

export function configureApiClient({
  baseUrl,
  credentials = "include",
}: ConfigureApiClientOptions) {
  client.setConfig({
    baseUrl,
    credentials,
  });

  // Runs before the client throws (or returns) its error, so consumers only
  // ever see an `ApiError` — never a raw body object or a bare string.
  // `response` is absent when the request never got one (network failure).
  // oxlint-disable-next-line promise/prefer-await-to-callbacks
  client.interceptors.error.use((error, response) =>
    toApiError(error, response?.status)
  );
}
