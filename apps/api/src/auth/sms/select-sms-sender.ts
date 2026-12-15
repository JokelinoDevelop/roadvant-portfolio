import { createLoggingSmsSender } from "./logging-sms-sender";
import type { SmsSender } from "./sms-sender";

export const SMS_PROVIDERS = ["off", "log"] as const;

export type SmsProvider = (typeof SMS_PROVIDERS)[number];

type SmsSenderConfig = {
  provider: SmsProvider | undefined;
  nodeEnv: "development" | "production" | "test";
};

/**
 * The configured sender, or `null` when phone verification is off. Without an
 * explicit provider, development and test log codes and production stays off
 * until a real provider is chosen.
 */
export function selectSmsSender({
  provider,
  nodeEnv,
}: SmsSenderConfig): SmsSender | null {
  const resolvedProvider =
    provider ?? (nodeEnv === "production" ? "off" : "log");

  if (resolvedProvider === "off") {
    return null;
  }

  if (nodeEnv === "production") {
    throw new Error(
      "SMS_PROVIDER=log would write verification codes to production logs"
    );
  }

  return createLoggingSmsSender();
}
