import type { OxlintOverride } from "oxlint";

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

export const importBoundaryOverrides: OxlintOverride[] = [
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
];
