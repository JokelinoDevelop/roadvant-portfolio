export {
  API_FALLBACK_MESSAGE,
  ApiError,
  toApiError,
  type ApiErrorIssue,
} from "./api-error";

export { client } from "./generated/client.gen";

export { configureApiClient } from "./setup";

export * from "./generated";
