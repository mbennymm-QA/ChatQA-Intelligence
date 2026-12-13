import { existsSync, unlinkSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { dirname } from "node:path";

const automationRoot = dirname(fileURLToPath(import.meta.url));
const runtimeConfigPath = resolve(automationRoot, "..", ".artifacts", "playwright-runtime.json");

export default async function globalTeardown(): Promise<void> {
  if (existsSync(runtimeConfigPath)) {
    unlinkSync(runtimeConfigPath);
  }
}
