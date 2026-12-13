import { test, expect } from "../../../src/fixtures/base.fixture";
import { testEnvironment } from "../../../src/config/env";
import { createAuthenticatedTestUser } from "../../../src/data/auth-helpers";
import { runBackendPython } from "../../../src/utils/backend-process";
import { recordSourceTrace } from "../../../src/utils/traceability";

test.describe("EPIC-08 API Validation, Diagnostics & Safe Errors — API", () => {
  test("Invalid email, blank title, and blank message return consistent validation errors @EPIC-08 @CHQA-030 @TC-054 @TS-API-01", async ({ api }, testInfo) => {
    recordSourceTrace(testInfo, {
      storyId: "CHQA-030",
      caseId: "TC-054",
      scenarioId: "TS-API-01",
      preconditions: "The application is running with isolated API validation.",
      testData: "Malformed email, whitespace-only conversation title, and whitespace-only message.",
    });
    const invalidEmail = await api.register({
      email: "not-an-email",
      full_name: "Validation User",
      password: "ValidPassword123",
    });
    expect(invalidEmail.status()).toBe(422);
    expect(await invalidEmail.json()).toMatchObject({ error: { message: "Request validation failed", status: 422 } });

    const account = await createAuthenticatedTestUser(api);
    expect((await api.createConversation(account.token, "   ")).status()).toBe(422);
    const conversation = await api.createConversation(account.token, "Validation checks");
    const id = ((await conversation.json()) as { id: number }).id;
    const blankMessage = await api.sendMessage(account.token, id, "   ");
    expect(blankMessage.status()).toBe(422);
    expect(await blankMessage.json()).toMatchObject({ error: { message: "Request validation failed", status: 422 } });
  });

  test("Provider error statuses are preserved and failed turns are rolled back @EPIC-08 @CHQA-031 @TC-055 @TS-API-02", async ({}, testInfo) => {
    recordSourceTrace(testInfo, {
      storyId: "CHQA-031",
      caseId: "TC-055",
      scenarioId: "TS-API-02",
      preconditions: "The backend route tests use a controlled provider double.",
      testData: "Simulated 504 timeout and 429 rate-limit responses.",
    });
    expect(() => runBackendPython(["-m", "unittest", "discover", "-s", "tests", "-p", "test_chat_provider_routes.py"])).not.toThrow();
  });

  test("Health diagnostics do not reveal tokens or configured credentials @EPIC-08 @CHQA-031 @CHQA-032 @TC-056 @TS-API-03", async ({ api }, testInfo) => {
    recordSourceTrace(testInfo, {
      storyId: "CHQA-031/032",
      caseId: "TC-056",
      scenarioId: "TS-API-03",
      preconditions: "A local isolated application has a generated JWT signing key and admin credentials.",
      testData: "Generated JWT secret, administrator password, and public health response.",
    });
    const response = await api.health();
    expect(response.status()).toBe(200);
    const health = JSON.stringify(await response.json());
    expect(health).not.toContain(testEnvironment.jwtSecret);
    expect(health).not.toContain(testEnvironment.adminPassword);
    expect(health).not.toContain(testEnvironment.adminEmail);
    expect(health).not.toContain(testEnvironment.diagnosticSecretMarker);
    testInfo.annotations.push({
      type: "partial-coverage",
      description: "Validates secret redaction from health output; process logs are not captured by this API test.",
    });
  });

  test("Health reports provider, model, key-presence metadata, and env-file status safely @EPIC-08 @CHQA-032 @TC-057 @TS-API-04", async ({ api }, testInfo) => {
    recordSourceTrace(testInfo, {
      storyId: "CHQA-032",
      caseId: "TC-057",
      scenarioId: "TS-API-04",
      preconditions: "The isolated app is configured with the Mock provider and a backend environment file.",
      testData: "Health metadata compared with the isolated runtime configuration.",
    });
    const response = await api.health();
    expect(response.status()).toBe(200);
    expect(await response.json()).toMatchObject({
      status: "ok",
      llm_provider: testEnvironment.provider,
      llm_model: testEnvironment.providerModel || null,
      llm_api_key_variable: null,
      llm_api_key_present: false,
      llm_api_key_empty: false,
      env_file_loaded: expect.any(Boolean),
    });
  });

  test("Health diagnostics and provider errors do not disclose secrets @EPIC-08 @CHQA-031 @CHQA-032 @TC-067 @TRACEABILITY-GAP", async ({ api }, testInfo) => {
    recordSourceTrace(testInfo, {
      storyId: "CHQA-031/032",
      caseId: "TC-067",
      preconditions: "The provider unit suite uses local mocked HTTP and private marker values.",
      testData: "Mocked Ollama errors carrying a private upstream response body.",
    });
    test.skip(testEnvironment.externalApp, "The dummy diagnostic secret is configured only for the isolated Playwright backend.");
    const health = JSON.stringify(await (await api.health()).json());
    expect(health).not.toContain(testEnvironment.jwtSecret);
    expect(health).not.toContain(testEnvironment.adminPassword);
    expect(health).not.toContain(testEnvironment.diagnosticSecretMarker);
    expect(() => runBackendPython(["-m", "unittest", "discover", "-s", "tests", "-p", "test_ollama_provider.py"])).not.toThrow();
  });
});
