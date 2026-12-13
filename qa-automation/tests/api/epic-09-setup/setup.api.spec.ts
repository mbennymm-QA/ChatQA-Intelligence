import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test, expect } from "../../../src/fixtures/base.fixture";
import { testEnvironment } from "../../../src/config/env";
import { runBackendPython } from "../../../src/utils/backend-process";
import { recordSourceTrace } from "../../../src/utils/traceability";

test.describe("EPIC-09 Developer Setup & Automated Testability — API", () => {
  test("Documented Ollama settings are environment configurable without API keys @EPIC-09 @CHQA-033 @TC-058 @TS-DEV-01", async ({ api }, testInfo) => {
    recordSourceTrace(testInfo, {
      storyId: "CHQA-033",
      caseId: "TC-058",
      scenarioId: "TS-DEV-01",
      preconditions: "Backend example environment and isolated runtime configuration are available.",
      testData: "OLLAMA_BASE_URL, OLLAMA_MODEL, LLM_PROVIDER, and safe health metadata.",
    });
    const examplePath = resolve(process.cwd(), "..", "backend", ".env.example");
    const example = readFileSync(examplePath, "utf8");
    expect(example).toContain("LLM_PROVIDER=ollama");
    expect(example).toContain("OLLAMA_BASE_URL=");
    expect(example).toContain("OLLAMA_MODEL=");
    expect(example).not.toMatch(/^(?:LLM_API_KEY|GROQ_API_KEY)=\S+/m);
    const health = (await (await api.health()).json()) as { llm_provider: string };
    expect(health.llm_provider).toBe(testEnvironment.provider);
    testInfo.annotations.push({
      type: "partial-coverage",
      description: "Verifies documented environment keys and active provider; startup failure with deliberately missing required configuration is not induced.",
    });
  });

  test("Admin seed uses the isolated environment credentials @EPIC-09 @CHQA-034 @TC-059 @TS-DEV-02", async ({ api }, testInfo) => {
    recordSourceTrace(testInfo, {
      storyId: "CHQA-034",
      caseId: "TC-059",
      scenarioId: "TS-DEV-02",
      preconditions: "The Playwright backend seed ran with generated credentials.",
      testData: "Ephemeral test administrator from the isolated runtime configuration.",
    });
    test.skip(!testEnvironment.adminEmail || !testEnvironment.adminPassword, "Requires generated administrator credentials.");
    const login = await api.login({
      email: testEnvironment.adminEmail,
      password: testEnvironment.adminPassword,
    });
    expect(login.status()).toBe(200);
    const result = (await login.json()) as { user: { role: string; email: string } };
    expect(result.user).toMatchObject({ role: "admin", email: testEnvironment.adminEmail });
    const health = JSON.stringify(await (await api.health()).json());
    expect(health).not.toContain(testEnvironment.adminPassword);
  });

  test("Provider tests pass without Ollama using mocked HTTP @EPIC-09 @CHQA-035 @TC-060 @TS-DEV-03", async ({}, testInfo) => {
    recordSourceTrace(testInfo, {
      storyId: "CHQA-035",
      caseId: "TC-060",
      scenarioId: "TS-DEV-03",
      preconditions: "The backend provider test environment is installed; no Ollama server is required.",
      testData: "Mocked Ollama provider success, timeout, model-missing, and malformed-response cases.",
    });
    expect(() => runBackendPython(["-m", "unittest", "discover", "-s", "tests", "-p", "test_ollama_provider.py"])).not.toThrow();
  });

  test("Ollama provider tests run offline with mocked HTTP @EPIC-09 @CHQA-035 @TC-070 @TRACEABILITY-GAP", async ({}, testInfo) => {
    recordSourceTrace(testInfo, {
      storyId: "CHQA-035",
      caseId: "TC-070",
      preconditions: "Backend provider tests are installed; Ollama service is not required.",
      testData: "MockTransport success, timeout, model-missing, malformed, and error responses.",
    });
    expect(() => runBackendPython(["-m", "unittest", "discover", "-s", "tests", "-p", "test_ollama_provider.py"])).not.toThrow();
  });
});
