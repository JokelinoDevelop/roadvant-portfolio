import {
  ConflictException,
  ForbiddenException,
  HttpException,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from "@nestjs/common";
import type { ArgumentsHost } from "@nestjs/common";
import { APIError } from "better-auth/api";
import { ZodValidationException } from "nestjs-zod";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { mock } from "vitest-mock-extended";
import { z } from "zod";

import type { IApiError } from "../schemas/api-error.schema";
import { apiErrorSchema } from "../schemas/api-error.schema";
import { ApiExceptionFilter } from "./api-exception.filter";

function catchException(cause: unknown) {
  const json = vi.fn<(body: IApiError) => void>();

  const status = vi.fn<(code: number) => { json: typeof json }>(() => ({
    json,
  }));

  const http = mock<ReturnType<ArgumentsHost["switchToHttp"]>>();
  http.getResponse.mockReturnValue({ status });
  const host = mock<ArgumentsHost>();
  host.getType.mockReturnValue("http");
  host.switchToHttp.mockReturnValue(http);

  new ApiExceptionFilter().catch(cause, host);

  return {
    body: apiErrorSchema.parse(json.mock.calls[0]?.[0]),
    status: status.mock.calls[0]?.[0],
  };
}

describe(ApiExceptionFilter, () => {
  beforeEach(() => {
    // The filter logs 5xx and serialization failures; keep the output quiet.
    vi.spyOn(Logger.prototype, "error").mockImplementation(() => {
      // silence
    });
  });

  it("keeps the status and message of a Nest exception", () => {
    const { body, status } = catchException(
      new NotFoundException("Organization abc not found")
    );

    expect(status).toBe(404);

    expect(body).toStrictEqual({
      error: "Not Found",
      message: "Organization abc not found",
      statusCode: 404,
    });
  });

  it("flattens a validation failure into dotted field issues", () => {
    const schema = z.object({
      name: z.string().min(1, "Name is required"),
      owner: z.object({ id: z.uuid("Must be a UUID") }),
    });

    const { error } = schema.safeParse({ name: "", owner: { id: "nope" } });

    const { body, status } = catchException(new ZodValidationException(error));

    expect(status).toBe(400);

    expect(body.issues).toStrictEqual([
      { message: "Name is required", path: "name" },
      { message: "Must be a UUID", path: "owner.id" },
    ]);
  });

  it("derives the reason phrase when the exception carries a custom body", () => {
    // What Better Auth's session guard throws — `{ code, message }`, no `error`.
    const { body } = catchException(
      new UnauthorizedException({
        code: "UNAUTHORIZED",
        message: "Unauthorized",
      })
    );

    expect(body.error).toBe("Unauthorized");
    expect(body.statusCode).toBe(401);
  });

  it("maps Better Auth's missing-active-organization guard failure to a bad request", () => {
    const { body, status } = catchException(
      new ForbiddenException({
        code: "FORBIDDEN",
        message: "Active organization is required",
      })
    );

    expect(status).toBe(400);

    expect(body).toStrictEqual({
      error: "Bad Request",
      message: "Active organization is required",
      statusCode: 400,
    });
  });

  it("answers a conflict without inventing issues", () => {
    const { body } = catchException(
      new ConflictException('Slug "acme" is already taken')
    );

    expect(body.issues).toBeUndefined();
    expect(body.statusCode).toBe(409);
  });

  it("keeps the status and reason of a Better Auth failure", () => {
    // `auth.api.*` throws better-call's `APIError`, which is not an
    // `HttpException` — without a branch for it this reaches the client as a
    // bare 500 with the actual reason swallowed.
    const { body, status } = catchException(
      new APIError("BAD_REQUEST", {
        code: "ORGANIZATION_ALREADY_EXISTS",
        message: "Organization already exists",
      })
    );

    expect(status).toBe(400);

    expect(body).toStrictEqual({
      error: "Bad Request",
      message: "Organization already exists",
      statusCode: 400,
    });
  });

  it("does not log a Better Auth 4xx as a server fault", () => {
    const error = vi.spyOn(Logger.prototype, "error");

    catchException(new APIError("CONFLICT", { message: "Slug taken" }));

    expect(error).not.toHaveBeenCalled();
  });

  it("ignores malformed validation issues without losing the error response", () => {
    const { body, status } = catchException(
      new HttpException(
        {
          message: "Invalid request",
          errors: [{ message: "Invalid load number", path: null }],
        },
        400
      )
    );

    expect(status).toBe(400);

    expect(body).toStrictEqual({
      error: "Bad Request",
      message: "Invalid request",
      statusCode: 400,
    });
  });

  it("keeps valid fields when another error field has the wrong type", () => {
    const { body } = catchException(
      new HttpException(
        {
          error: 123,
          message: "Invalid request",
          errors: [{ message: "Required", path: ["stops", 0, "city"] }],
        },
        400
      )
    );

    expect(body).toStrictEqual({
      error: "Bad Request",
      message: "Invalid request",
      issues: [{ message: "Required", path: "stops.0.city" }],
      statusCode: 400,
    });
  });

  it("never leaks an unhandled error to the client", () => {
    const { body, status } = catchException(
      new Error("connection string postgres://user:hunter2@db")
    );

    expect(status).toBe(500);

    expect(body).toStrictEqual({
      error: "Internal Server Error",
      message: "Internal server error",
      statusCode: 500,
    });
  });
});
