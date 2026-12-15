import { defineConfig } from "oxlint";
import antiSlop from "ultracite/oxlint/anti-slop";
import core from "ultracite/oxlint/core";
import react from "ultracite/oxlint/react";
import shadcn from "ultracite/oxlint/shadcn";
import tanstack from "ultracite/oxlint/tanstack";
import vitest from "ultracite/oxlint/vitest";

import { importBoundaryOverrides } from "./tooling/oxlint/import-boundaries.ts";

export default defineConfig({
  extends: [core, vitest, react, tanstack, antiSlop],
  ignorePatterns: [
    "apps/web/src/components/**/*",
    "apps/web/src/routeTree.gen.ts",
    "apps/mobile/src/features/driver/tracking/storage/drizzle/**/*",
    "packages/api-client/src/generated/**/*",
  ],
  jsPlugins: [
    "@stylistic/eslint-plugin",
    ...(shadcn.jsPlugins ?? []),
    {
      name: "@tanstack/router",
      specifier: "@tanstack/eslint-plugin-router",
    },
  ],
  overrides: [
    {
      // Expo Router dynamic route filenames preserve parameter names.
      files: ["apps/mobile/src/app/**/*.{ts,tsx}"],
      rules: { "unicorn/filename-case": "off" },
    },
    {
      files: ["apps/web/src/**/*.{ts,tsx}"],
      rules: {
        ...shadcn.rules,
        // The linter's grammar reads any unknown `text-*` as a colour. These
        // are the type sizes apps/web/src/styles.css adds (keep in step with
        // `customFontSizes` in apps/web/src/lib/utils.ts).
        "shadcn/no-raw-colors": [
          "error",
          {
            allow: [
              "text-caps",
              "text-meta",
              "text-control",
              "text-menu",
              "text-dialog-title",
              "text-title",
              "text-hero",
              "text-display",
            ],
          },
        ],
      },
    },
    {
      files: ["apps/mobile/src/**/*.{ts,tsx}"],
      rules: {
        "no-use-before-define": "off",
        "node/global-require": "off",
        "react/no-unstable-nested-components": "off",
        // Hermes in the installed React Native lacks Array.prototype.toSorted, so the
        // rule's suggested fix crashes on device; sort a freshly built array instead.
        "unicorn/no-array-sort": "off",
        "unicorn/prefer-module": "off",
      },
    },
    {
      files: ["apps/api/**/*.{ts,tsx}"],
      rules: {
        "class-methods-use-this": "off",
        "typescript/consistent-type-imports": "off",
        "typescript/no-extraneous-class": [
          "error",
          {
            allowWithDecorator: true,
          },
        ],
        "typescript/parameter-properties": [
          "error",
          {
            prefer: "parameter-property",
          },
        ],
      },
    },
    {
      // The validated env modules are the one place each runtime reads
      // `process.env`. Expo inlines `EXPO_PUBLIC_*` only for literal reads.
      files: [
        "apps/api/src/env.ts",
        "apps/mobile/src/lib/env.ts",
        "packages/email/src/env.ts",
      ],
      rules: { "node/no-process-env": "off" },
    },
    {
      // Build-tool configs and repository scripts run outside the app, before
      // or without its env module.
      files: [
        "{apps,packages}/*/*.config.{js,mjs,cjs,ts,mts}",
        "{apps,packages}/*/scripts/**/*.{js,mjs,cjs,ts,mts}",
        "brand/tools/**/*.mjs",
      ],
      rules: { "no-console": "off", "node/no-process-env": "off" },
    },
    {
      // The API test harness writes container settings into `process.env`
      // before importing the app (see apps/api/AGENTS.md §9).
      files: ["apps/api/test/**/*.ts"],
      rules: { "node/no-process-env": "off" },
    },
    {
      // Command-line entry points whose output is the terminal, not a log.
      files: [
        "apps/api/src/core/database/seed.ts",
        "apps/api/src/core/database/seed-refresh.ts",
        "apps/api/src/generate-openapi.ts",
        "packages/api-client/watcher.js",
      ],
      rules: { "no-console": "off" },
    },
    {
      // The mobile app's single log sink; features call it instead of console.
      // It accepts whatever a catch clause caught, so `unknown` is the type.
      files: ["apps/mobile/src/lib/logger.ts"],
      rules: {
        "anti-slop/no-unknown-parameters": "off",
        "no-console": "off",
      },
    },
    ...importBoundaryOverrides,
    {
      // The TanStack preset disables alphabetical sorting for inference-sensitive
      // options. The router plugin enforces the required property order in routes.
      files: ["apps/web/src/routes/**/*.{ts,tsx}"],
      rules: {
        // @tanstack/eslint-plugin-router — align with `flat/recommended` (web file routes).
        // @see https://tanstack.com/router/latest/docs/eslint/eslint-plugin-router
        "@tanstack/router/create-route-property-order": "error",
        "@tanstack/router/route-param-names": "error",
      },
    },
  ],
  rules: {
    "func-style": [
      "error",
      "declaration",
      {
        allowArrowFunctions: true,
      },
    ],
    "no-inline-comments": "off",
    "no-use-before-define": [
      "error",
      {
        classes: true,
        functions: false,
        variables: true,
      },
    ],
    "react/no-children-prop": "off",
    "react/function-component-definition": "off", // Disabled: allow arrow and declaration styles
    "react/todo": "off", // Disabled: inactive react compiler limitation
    "react/unsupported-syntax": "off", // Disabled: inactive react compiler limitation
    "typescript/consistent-type-definitions": ["error", "type"],
    "max-classes-per-file": ["off"],
    // Product code reads configuration through a validated env module and
    // logs through the Nest Logger (API) or `lib/logger.ts` (mobile).
    "no-console": "error",
    "node/no-process-env": "error",
    "anti-slop/no-module-mocking": "off",
    "anti-slop/no-shape-in-symbol-names": "off",
    "@stylistic/padding-line-between-statements": [
      "error",

      // Separate exported declarations (including schemas, DTOs, and types).
      {
        blankLine: "always",
        prev: "*",
        next: "export",
      },
      {
        blankLine: "always",
        prev: "export",
        next: "*",
      },

      // Separate substantial operations from surrounding code.
      {
        blankLine: "always",
        prev: ["multiline-const", "multiline-let", "multiline-expression"],
        next: "*",
      },
      {
        blankLine: "always",
        prev: "*",
        next: ["multiline-const", "multiline-let", "multiline-expression"],
      },

      // Separate control flow from preceding work.
      {
        blankLine: "always",
        prev: "*",
        next: ["if", "for", "while", "do", "switch", "try"],
      },

      // Separate completed blocks from the next step.
      {
        blankLine: "always",
        prev: "block-like",
        next: "*",
      },

      // Make function exits stand out.
      {
        blankLine: "always",
        prev: "*",
        next: ["return", "throw"],
      },
    ],
  },
});
