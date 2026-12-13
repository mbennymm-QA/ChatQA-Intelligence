import { randomBytes, randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { config as loadDotEnv } from "dotenv";
import { defineConfig, devices } from "@playwright/test";

const automationRoot = dirname(fileURLToPath(import.meta.url));
loadDotEnv({ path: resolve(automationRoot, ".env") });

const useExternalApp = process.env.E2E_EXTERNAL_APP?.toLowerCase() === "true";
const apiPort = process.env.E2E_API_PORT ?? "8123";
const webPort = process.env.E2E_WEB_PORT ?? "5174";
const apiBaseUrl = useExternalApp
  ? process.env.E2E_API_BASE_URL ?? "http://127.0.0.1:8000"
  : `http://127.0.0.1:${apiPort}`;
const webBaseUrl = useExternalApp
  ? process.env.E2E_WEB_BASE_URL ?? "http://127.0.0.1:5173"
  : `http://127.0.0.1:${webPort}`;

process.env.E2E_API_BASE_URL = apiBaseUrl;
process.env.E2E_WEB_BASE_URL = webBaseUrl;

const databaseFile = resolve(automationRoot, ".artifacts", "chatqa-playwright.sqlite");
const databaseUrl = `sqlite:///${databaseFile.replace(/\\/g, "/")}`;
mkdirSync(dirname(databaseFile), { recursive: true });
const runtimeConfigPath = resolve(automationRoot, ".artifacts", "playwright-runtime.json");
const persistedRuntime = !useExternalApp && existsSync(runtimeConfigPath)
  ? (JSON.parse(readFileSync(runtimeConfigPath, "utf8")) as {
      jwtSecret: string;
      adminEmail: string;
      adminPassword: string;
      diagnosticSecretMarker: string;
    })
  : undefined;

if (!useExternalApp) {
  process.env.E2E_JWT_SECRET = persistedRuntime?.jwtSecret ?? randomBytes(32).toString("hex");
  process.env.E2E_ADMIN_EMAIL = persistedRuntime?.adminEmail ?? `qa-admin-${randomUUID()}@example.com`;
  process.env.E2E_ADMIN_PASSWORD = persistedRuntime?.adminPassword ?? `${randomBytes(32).toString("hex")}A7`;
}
const diagnosticSecretMarker = persistedRuntime?.diagnosticSecretMarker ?? randomUUID();

const testJwtSecret = process.env.E2E_JWT_SECRET ?? "";
const adminEmail = process.env.E2E_ADMIN_EMAIL ?? "";
const adminPassword = process.env.E2E_ADMIN_PASSWORD ?? "";
const provider = process.env.E2E_LLM_PROVIDER ?? (useExternalApp ? "" : "mock");
const providerModel = process.env.E2E_LLM_MODEL ?? "";
const expectedProviderFailure = process.env.E2E_EXPECT_PROVIDER_FAILURE ?? "";
const databaseKind = process.env.E2E_DATABASE_KIND ?? (useExternalApp ? "unknown" : "sqlite");
writeFileSync(
  runtimeConfigPath,
  JSON.stringify({
    apiBaseUrl,
    webBaseUrl,
    adminEmail,
    adminPassword,
    jwtSecret: testJwtSecret,
    externalApp: useExternalApp,
    provider,
    providerModel,
    expectedProviderFailure,
    databaseKind,
    databaseUrl: useExternalApp ? process.env.E2E_DATABASE_URL ?? "" : databaseUrl,
    diagnosticSecretMarker,
  }),
  "utf8",
);
const inheritedSystemEnvironment = {
  PATH: process.env.PATH ?? "",
  SystemRoot: process.env.SystemRoot ?? "",
  TEMP: process.env.TEMP ?? "",
  TMP: process.env.TMP ?? "",
  USERPROFILE: process.env.USERPROFILE ?? "",
  PATHEXT: process.env.PATHEXT ?? "",
  ComSpec: process.env.ComSpec ?? "",
};

const webServer = useExternalApp
  ? undefined
  : [
      {
        command: "powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts\\start-isolated-backend.ps1",
        cwd: automationRoot,
        url: `${apiBaseUrl}/api/health`,
        reuseExistingServer: false,
        timeout: 120_000,
        env: {
          ...inheritedSystemEnvironment,
          APP_ENV: "test",
          DATABASE_URL: databaseUrl,
          E2E_API_PORT: apiPort,
          E2E_DATABASE_FILE: databaseFile,
          FRONTEND_ORIGIN: webBaseUrl,
          JWT_SECRET_KEY: testJwtSecret,
          LLM_PROVIDER: "mock",
          LLM_API_KEY: diagnosticSecretMarker,
          SEED_ADMIN_EMAIL: adminEmail,
          SEED_ADMIN_PASSWORD: adminPassword,
        },
      },
      {
        command: `npm run dev -- --host 127.0.0.1 --port ${webPort} --strictPort`,
        cwd: resolve(automationRoot, "..", "frontend"),
        url: `${webBaseUrl}/login`,
        reuseExistingServer: false,
        timeout: 120_000,
        env: {
          ...inheritedSystemEnvironment,
          VITE_API_BASE_URL: apiBaseUrl,
        },
      },
    ];

export default defineConfig({
  testDir: "./tests",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: Number(process.env.E2E_WORKERS ?? "1"),
  reporter: [
    ["list"],
    ["html", { outputFolder: "playwright-report", open: "never" }],
  ],
  outputDir: "test-results",
  globalTeardown: "./scripts/global-teardown.ts",
  timeout: 30_000,
  expect: { timeout: 5_000 },
  use: {
    headless: true,
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
    video: "retain-on-failure",
  },
  projects: [
    {
      name: "api",
      testMatch: "**/*.api.spec.ts",
      use: { baseURL: apiBaseUrl },
    },
    {
      name: "ui",
      testMatch: "**/*.ui.spec.ts",
      use: { ...devices["Desktop Chrome"], baseURL: webBaseUrl },
    },
  ],
  webServer,
});
