import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export interface TestEnvironment {
  apiBaseUrl: string;
  webBaseUrl: string;
  adminEmail: string;
  adminPassword: string;
  jwtSecret: string;
  externalApp: boolean;
  provider: string;
  providerModel: string;
  expectedProviderFailure: string;
  databaseKind: string;
  databaseUrl: string;
  diagnosticSecretMarker: string;
}

const runtimeConfigPath = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../../.artifacts/playwright-runtime.json",
);
export const testEnvironment = JSON.parse(
  readFileSync(runtimeConfigPath, "utf8"),
) as TestEnvironment;
