import type { UserConfig } from "@commitlint/types";

/**
 * Conventional Commits for every commit and pull request title:
 * `type(scope): subject`, scope optional. Merge commits are ignored by
 * commitlint's defaults. See docs/engineering/conventions.md#git.
 */
const config: UserConfig = {
  extends: ["@commitlint/config-conventional"],
  rules: {
    "scope-enum": [
      2,
      "always",
      [
        "api",
        "web",
        "mobile",
        "marketing",
        "api-client",
        "email",
        "shared",
        "config",
        "deps",
      ],
    ],
    "type-enum": [
      2,
      "always",
      [
        "feat",
        "fix",
        "docs",
        "chore",
        "refactor",
        "test",
        "perf",
        "build",
        "ci",
        "style",
        "revert",
      ],
    ],
  },
};

export default config;
