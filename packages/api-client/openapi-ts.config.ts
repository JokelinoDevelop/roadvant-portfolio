import { defineConfig } from "@hey-api/openapi-ts";

export default defineConfig({
  input: "./openapi.json",
  output: {
    clean: true,
    path: "src/generated",
  },
  plugins: [
    "@hey-api/client-fetch",
    "@hey-api/typescript",
    {
      name: "@hey-api/sdk",
      operations: {
        methodName: {
          case: "camelCase",
          name: nestJsMethodName,
        },
        strategy: "byTags",
      },
    },
  ],
});

/**
 * Transforms a method name to a NestJS-compatible method name.
 * @param value - The method name to transform.
 * @returns The transformed method name.
 */
function nestJsMethodName(value: string) {
  if (value.includes("_")) {
    return value.split("_").at(-1) ?? value;
  }

  const match = value.match(/^.*?Controller(?<method>.*)$/u);

  if (!match?.[1]) {
    return value;
  }

  const method = match.groups?.method ?? value;

  return method.charAt(0).toLowerCase() + method.slice(1);
}
