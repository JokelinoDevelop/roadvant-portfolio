import { z } from "zod";

/**
 * Express's `trust proxy` setting, read from the environment: `false`, a hop
 * count (`2`), or a comma-separated list of addresses, CIDR ranges and the
 * names Express knows (`loopback, 10.0.0.0/8`). `true` is refused: it trusts
 * every `X-Forwarded-For` hop, which lets any client choose its own address
 * and with it a fresh rate-limit allowance.
 */
export const trustProxySchema = z
  .string()
  .trim()
  .transform((value, ctx): boolean | number | string[] => {
    if (value === "true") {
      ctx.addIssue({
        code: "custom",
        message:
          "TRUST_PROXY=true trusts any client's X-Forwarded-For; give a hop count or the proxies' addresses",
      });

      return z.NEVER;
    }

    if (value === "false") {
      return false;
    }

    if (/^\d+$/u.test(value)) {
      return Number(value);
    }

    const addresses = value
      .split(",")
      .map((address) => address.trim())
      .filter((address) => address.length > 0);

    if (addresses.length === 0) {
      ctx.addIssue({
        code: "custom",
        message: "TRUST_PROXY lists no addresses",
      });

      return z.NEVER;
    }

    return addresses;
  });
