import { defineConfig } from "oxlint";
import antiSlop from "ultracite/oxlint/anti-slop";
import core from "ultracite/oxlint/core";
import nestjs from "ultracite/oxlint/nestjs";
import react from "ultracite/oxlint/react";
import shadcn from "ultracite/oxlint/shadcn";
import tanstack from "ultracite/oxlint/tanstack";
import vitest from "ultracite/oxlint/vitest";

/** Apps consume the generated SDK only through the package entry point. */
const apiClientInternals = {
  group: ["@roadvant/api-client/**", "**/api-client/src/**"],
  message: "Import from `@roadvant/api-client`; generated files are internal.",
};

/**
 * Repositories registered in `DeliveryCoreModule` or shared on purpose
 * (`ActivityWriterModule`); every sub-module may inject them.
 */
const SHARED_API_REPOSITORIES = [
  "**/delivery/deliveries.repository",
  "**/delivery/deliveries-read.repository",
  "**/delivery/delivery-locks.repository",
  "**/driver-requests/driver-requests.repository",
  "**/activity/activity-writer.repository",
  // The teams audit trail, written by every teams workflow (customer teams).
  "**/activity/team-activity.repository",
];

/**
 * A repository stays private to its folder: another deliveries sub-folder or
 * another feature goes through that folder's module and service.
 * `allowed` lists the documented exceptions of one file.
 */
function apiRepositoryBoundary(allowed: string[] = []) {
  return [
    "error",
    {
      patterns: [
        apiClientInternals,
        {
          allowTypeImports: true,
          group: [
            "../*/**/*.repository",
            "../../*/**/*.repository",
            "../../../*/**/*.repository",
            "@/**/*.repository",
            ...[...SHARED_API_REPOSITORIES, ...allowed].map(
              (pattern) => `!${pattern}`
            ),
          ],
          message:
            "Repositories are private to their folder; inject the owning module's service (api plan, C5).",
        },
      ],
    },
  ] as const;
}

export default defineConfig({
  extends: [core, vitest, react, tanstack, nestjs, antiSlop],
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
      files: ["apps/api/src/core/database/schemas/**/*.{ts,tsx}"],
      rules: { "sort-keys": "off" },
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
    {
      files: ["apps/**/*.{ts,tsx}"],
      rules: {
        "no-restricted-imports": ["error", { patterns: [apiClientInternals] }],
      },
    },
    {
      files: ["apps/api/src/**/*.ts"],
      rules: { "no-restricted-imports": apiRepositoryBoundary() },
    },
    // Documented exceptions to the repository boundary. Each reads or writes
    // through another folder's repository for a reason given here.
    {
      // `findAssignment`, the driver-assignment read the delivery lock
      // boundary is built on; a copy would fork lock-sensitive SQL.
      files: [
        "apps/api/src/deliveries/check-ins/driver-check-ins.service.ts",
        "apps/api/src/deliveries/driver-progress/driver-equipment.service.ts",
      ],
      rules: {
        "no-restricted-imports": apiRepositoryBoundary([
          "**/tracking/tracking-sessions.repository",
        ]),
      },
    },
    {
      // As above, plus recording the cancellation email in the driver's
      // cancellation transaction.
      files: [
        "apps/api/src/deliveries/driver-progress/driver-progress.service.ts",
      ],
      rules: {
        "no-restricted-imports": apiRepositoryBoundary([
          "**/tracking/tracking-sessions.repository",
          "**/email/driver-cancellation-email.repository",
        ]),
      },
    },
    {
      // The latest check-in shown on the delivery detail.
      files: ["apps/api/src/deliveries/delivery/delivery-queries.service.ts"],
      rules: {
        "no-restricted-imports": apiRepositoryBoundary([
          "**/check-ins/delivery-check-ins.repository",
        ]),
      },
    },
    {
      // Sending a request records its email dispatch and reads the stop plan
      // in the same transaction.
      files: [
        "apps/api/src/deliveries/driver-requests/broker-driver-requests.service.ts",
      ],
      rules: {
        "no-restricted-imports": apiRepositoryBoundary([
          "**/email/request-email.repository",
          "**/stops/stop-plans.repository",
        ]),
      },
    },
    {
      // Registered outside its folder: only remaining distance reads the
      // route corridor.
      files: [
        "apps/api/src/deliveries/routing/distance.module.ts",
        "apps/api/src/deliveries/routing/remaining-distance.service.ts",
      ],
      rules: {
        "no-restricted-imports": apiRepositoryBoundary([
          "**/geofencing/route-corridor.repository",
        ]),
      },
    },
    {
      // Registered outside its folder; see StopsModule.
      files: ["apps/api/src/deliveries/stops/stops.module.ts"],
      rules: {
        "no-restricted-imports": apiRepositoryBoundary([
          "**/geofencing/stop-warnings.repository",
        ]),
      },
    },
    {
      // Sub-folders of one sub-domain.
      files: [
        "apps/api/src/deliveries/accessorials/detention/detention.service.ts",
      ],
      rules: {
        "no-restricted-imports": apiRepositoryBoundary([
          "**/settings/accessorial-settings.repository",
        ]),
      },
    },
    {
      files: [
        "apps/api/src/deliveries/tracking/retention/tracking-retention.service.ts",
      ],
      rules: {
        "no-restricted-imports": apiRepositoryBoundary([
          "**/trip-summary/trip-summary.repository",
        ]),
      },
    },
    {
      // The driver's history applies the same retention cutoff as the
      // broker's (`effectiveCutoff`, a pure function).
      files: ["apps/api/src/driver/reads/driver-reads.repository.ts"],
      rules: {
        "no-restricted-imports": apiRepositoryBoundary([
          "**/tracking/tracking-history.repository",
        ]),
      },
    },
    {
      // Erasure deletes the organization's exports.
      files: [
        "apps/api/src/organizations/deletion/organization-deletion.module.ts",
      ],
      rules: {
        "no-restricted-imports": apiRepositoryBoundary([
          "**/export/organization-export.repository",
        ]),
      },
    },
    {
      // Unit tests mock repositories wherever they live.
      files: ["apps/api/src/**/*.test.ts"],
      rules: {
        "no-restricted-imports": ["error", { patterns: [apiClientInternals] }],
      },
    },
    {
      // TanStack Router: property order in createFileRoute/createRoute affects TS inference;
      // eslint(sort-keys) would alphabetize and break ctx.deps / search types.
      files: ["apps/web/src/routes/**/*.{ts,tsx}"],
      rules: {
        // @tanstack/eslint-plugin-router — align with `flat/recommended` (web file routes).
        // @see https://tanstack.com/router/latest/docs/eslint/eslint-plugin-router
        "@tanstack/router/create-route-property-order": "error",
        "@tanstack/router/route-param-names": "error",
        "sort-keys": "off",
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
    "unicorn/import-style": ["error"],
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
