import { exec } from "node:child_process";
import path from "node:path";
import { promisify } from "node:util";

import { watch } from "chokidar";

const execAsync = promisify(exec);

const API_SOURCE = "../../apps/api/src";
const ROOT = path.resolve(import.meta.dirname, "../..");
const GENERATE_COMMAND = "pnpm generate:api-client";

let timeout;
let running = false;

async function runGenerateApiClient() {
  running = true;
  console.log("[generate:api-client] running...");

  try {
    const { stdout, stderr } = await execAsync(GENERATE_COMMAND, { cwd: ROOT });

    if (stderr) {
      console.error(stderr);
    }

    if (stdout) {
      console.log(stdout);
    }
  } catch (error) {
    console.error("[generate:api-client] failed:", error.message);
  } finally {
    running = false;
  }
}

function regenerateApiClient(filePath) {
  console.log(`[generate:api-client] change detected: ${filePath}`);
  clearTimeout(timeout);

  timeout = setTimeout(() => {
    if (running) {
      return;
    }

    void runGenerateApiClient();
  }, 500);
}

console.log("Watching", API_SOURCE);

watch(API_SOURCE, { ignoreInitial: true, persistent: true })
  .on("add", regenerateApiClient)
  .on("change", regenerateApiClient)
  .on("ready", () => console.log("Watcher ready."));
