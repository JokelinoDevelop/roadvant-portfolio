import { readFile } from "node:fs/promises";
import path from "node:path";

import { describe, expect, it } from "vitest";
import { z } from "zod";

const packageJsonSchema = z.object({
  scripts: z.record(z.string(), z.string()).optional(),
});

const tsConfigSchema = z.object({
  extends: z.string().optional(),
  compilerOptions: z.object({ outDir: z.string().optional() }).optional(),
});

const apiRoot = path.resolve(import.meta.dirname, "..");

async function readJson<T>(fileName: string, schema: z.ZodType<T>): Promise<T> {
  const contents = await readFile(path.join(apiRoot, fileName), "utf-8");

  return schema.parse(JSON.parse(contents));
}

describe("OpenAPI build isolation", () => {
  it("uses an output directory separate from the live API build", async () => {
    const [packageJson, apiBuildConfig, openApiBuildConfig] = await Promise.all(
      [
        readJson("package.json", packageJsonSchema),
        readJson("tsconfig.build.json", tsConfigSchema),
        readJson("tsconfig.openapi.json", tsConfigSchema),
      ]
    );

    expect(apiBuildConfig.compilerOptions?.outDir).toBe("./dist");
    expect(openApiBuildConfig.extends).toBe("./tsconfig.build.json");
    expect(openApiBuildConfig.compilerOptions?.outDir).toBe("./.openapi-dist");

    const command = packageJson.scripts?.["generate:openapi"];

    expect(command).toContain("nest build --path tsconfig.openapi.json");
    expect(command).toMatch(/ \.openapi-dist\/generate-openapi\.js$/u);
  });
});
