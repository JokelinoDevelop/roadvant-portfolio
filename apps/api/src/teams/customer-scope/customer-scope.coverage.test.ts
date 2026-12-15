import { readdirSync } from "node:fs";
import path from "node:path";

import { RequestMethod } from "@nestjs/common";
import type { Type } from "@nestjs/common";
import { METHOD_METADATA, PATH_METADATA } from "@nestjs/common/constants";
import { beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";

import { CUSTOMER_SCOPE_METADATA } from "./customer-scope.metadata";

/** Tests run from the API package root. */
const SOURCE_ROOT = path.resolve("src");

/** Base paths whose routes read or write a customer, a delivery or what hangs off one. */
const SCOPED_BASES = ["deliveries", "customers"];

/**
 * Routes under those bases that deliberately skip the customer scope, each
 * with the reason. Everything else must declare it.
 */
const UNSCOPED = new Map<string, string>([
  // Background evaluation health for operators; names no delivery or customer.
  ["GET deliveries/geofence-evaluation/health", "operational health"],
]);

const RECORD_PARAMS = new Set(["id", "deliveryId", "customerId"]);

/** A class export: controllers are classes, everything else is skipped. */
const controllerClassSchema = z.custom<Type<unknown>>(
  // oxlint-disable-next-line anti-slop/no-runtime-typeof -- module exports are untyped; a class is the shape being selected
  (value) => typeof value === "function"
);

const pathSchema = z.string();

const methodSchema = z.enum(RequestMethod);

const scopeMetadataSchema = z
  .object({
    record: z.object({ param: z.string() }).nullable(),
  })
  .optional();

type ScopedRoute = {
  controller: string;
  route: string;
  metadata: z.infer<typeof scopeMetadataSchema>;
};

function controllerFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const filePath = path.join(directory, entry.name);

    if (entry.isDirectory()) {
      return controllerFiles(filePath);
    }

    return entry.name.endsWith(".controller.ts") ? [filePath] : [];
  });
}

function joinPath(base: string, routePath: string) {
  return [base, routePath]
    .map((part) => part.replaceAll(/^\/+|\/+$/gu, ""))
    .filter((part) => part !== "")
    .join("/");
}

function isScopedBase(base: string) {
  return SCOPED_BASES.some(
    (scoped) => base === scoped || base.startsWith(`${scoped}/`)
  );
}

/** Route handlers of one controller class whose base path is scoped. */
function routesOf(controller: string, candidate: Type<unknown>): ScopedRoute[] {
  const base = pathSchema.safeParse(
    Reflect.getMetadata(PATH_METADATA, candidate)
  );

  if (!base.success || !isScopedBase(base.data)) {
    return [];
  }

  const classMetadata = scopeMetadataSchema.parse(
    Reflect.getMetadata(CUSTOMER_SCOPE_METADATA, candidate)
  );

  const prototype: Type<unknown> = candidate.prototype;

  return Object.getOwnPropertyNames(prototype).flatMap((name) => {
    const handler: Type<unknown> = Object.getOwnPropertyDescriptor(
      prototype,
      name
    )?.value;

    const routePath = pathSchema.safeParse(
      Reflect.getMetadata(PATH_METADATA, handler)
    );

    const method = methodSchema.safeParse(
      Reflect.getMetadata(METHOD_METADATA, handler)
    );

    if (name === "constructor" || !routePath.success || !method.success) {
      return [];
    }

    const handlerMetadata = scopeMetadataSchema.parse(
      Reflect.getMetadata(CUSTOMER_SCOPE_METADATA, handler)
    );

    return [
      {
        controller,
        route: `${RequestMethod[method.data]} ${joinPath(base.data, routePath.data)}`,
        metadata: handlerMetadata ?? classMetadata,
      },
    ];
  });
}

async function scopedRoutes(): Promise<ScopedRoute[]> {
  const files = controllerFiles(SOURCE_ROOT);

  const routes: ScopedRoute[] = [];

  // One at a time: importing every controller at once races Node's first
  // `require` of `@nestjs/swagger` inside nestjs-zod against modules still
  // loading, and `@ZodResponse` then fails now and then.
  for (const file of files) {
    const controller = path.relative(SOURCE_ROOT, file);

    const exported = z
      .record(z.string(), z.unknown())
      // oxlint-disable-next-line eslint/no-await-in-loop -- Sequential on purpose, see above.
      .parse(await import(file));

    routes.push(
      ...Object.values(exported).flatMap((candidate) =>
        controllerClassSchema.safeParse(candidate).success
          ? routesOf(controller, controllerClassSchema.parse(candidate))
          : []
      )
    );
  }

  return routes;
}

function problemOf({ route, metadata }: ScopedRoute): string[] {
  if (UNSCOPED.has(route)) {
    return [];
  }

  if (!metadata) {
    return [`${route}: no customer scope decorator`];
  }

  const recordParam = [...route.matchAll(/:(?<name>\w+)/gu)]
    .map((match) => match.groups?.name)
    .find((name) => name !== undefined && RECORD_PARAMS.has(name));

  if (recordParam && metadata.record?.param !== recordParam) {
    return [
      `${route}: path names :${recordParam} but the scope checks ${metadata.record?.param ?? "no record"}`,
    ];
  }

  return [];
}

describe("customer scope coverage", () => {
  let routes: ScopedRoute[];

  // Load every controller once, allowing for a cold transform on CI.
  beforeAll(async () => {
    routes = await scopedRoutes();
  }, 30_000);

  it("finds the delivery and customer controllers it guards", () => {
    const controllers = new Set(routes.map((route) => route.controller));

    // A refactor that moves controllers must not silently empty this check.
    expect(controllers.size).toBeGreaterThanOrEqual(15);
  });

  it("scopes every delivery and customer route, and checks the record a path names", () => {
    expect(routes.flatMap(problemOf)).toStrictEqual([]);
  });
});
