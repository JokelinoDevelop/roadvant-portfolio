import { inject } from "vitest";

import { TEST_ENVIRONMENT_KEY } from "./helpers/test-environment";

const environment = inject(TEST_ENVIRONMENT_KEY);

Object.assign(process.env, environment);
