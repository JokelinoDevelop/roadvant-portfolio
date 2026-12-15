import { Writable } from "node:stream";

import { pinoHttp } from "pino-http";
import { describe, expect, it } from "vitest";

import { REDACTED_LOG_PATHS } from "./logger.constants";

type RequestLogEntry = {
  req: { headers: Record<string, string> };
  res: { headers: Record<string, string> };
};

function captureLogLine(entry: RequestLogEntry) {
  let line = "";

  const destination = new Writable({
    write(chunk, _encoding, done) {
      line += String(chunk);
      done();
    },
  });

  pinoHttp(
    { redact: { censor: "[redacted]", paths: REDACTED_LOG_PATHS } },
    destination
  ).logger.info(entry, "request completed");

  return line;
}

describe("request log redaction", () => {
  it("keeps session credentials out of request log lines", () => {
    const line = captureLogLine({
      req: {
        headers: {
          authorization: "Bearer secret-token",
          cookie: "better-auth.session_token=secret-session",
          host: "localhost",
        },
      },
      res: { headers: { "set-cookie": "better-auth.session_token=secret" } },
    });

    expect(line).not.toContain("secret");
    expect(line).toContain('"host":"localhost"');
  });
});
