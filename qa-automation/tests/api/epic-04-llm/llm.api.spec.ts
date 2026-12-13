import { test, expect } from "../../../src/fixtures/base.fixture";
import { testEnvironment } from "../../../src/config/env";
import { createAuthenticatedTestUser } from "../../../src/data/auth-helpers";
import { runBackendPython } from "../../../src/utils/backend-process";
import { recordSourceTrace } from "../../../src/utils/traceability";

const ollamaSuite = ["-m", "unittest", "discover", "-s", "tests", "-p", "test_ollama_provider.py"];

test.describe("EPIC-04 LLM Provider Configuration & Resilience — API", () => {
  test("Configured Ollama provider uses its configured model and local client @EPIC-04 @CHQA-014 @TC-030 @TS-LLM-01", async ({}, testInfo) => {
    recordSourceTrace(testInfo, {
      storyId: "CHQA-014",
      caseId: "TC-030",
      scenarioId: "TS-LLM-01",
      preconditions: "Ollama settings and the provider test suite are available.",
      testData: "Configured local base URL and model llama3.2.",
    });
    expect(() => runBackendPython(ollamaSuite)).not.toThrow();
    expect(() => runBackendPython(["-m", "unittest", "discover", "-s", "tests", "-p", "test_openai_compatible.py"])).not.toThrow();
    testInfo.annotations.push({
      type: "partial-coverage",
      description: "Validates configuration selection and request model using mocked HTTP; does not contact a live Ollama service.",
    });
  });

  test("Ollama provider parses mocked response and includes context @EPIC-04 @CHQA-014 @CHQA-015 @TC-031 @TS-LLM-02", async ({}, testInfo) => {
    recordSourceTrace(testInfo, {
      storyId: "CHQA-014/015",
      caseId: "TC-031",
      scenarioId: "TS-LLM-02",
      preconditions: "Ollama provider tests use a mocked HTTP transport.",
      testData: "Mocked successful chat response and prior conversation turns.",
    });
    expect(() => runBackendPython(ollamaSuite)).not.toThrow();
    testInfo.annotations.push({
      type: "partial-coverage",
      description: "Validates the real provider against a mocked Ollama response; no live Ollama inference is run.",
    });
  });

  test("Unavailable Ollama service returns a safe failure @EPIC-04 @CHQA-016 @TC-032 @TS-LLM-03", async ({}, testInfo) => {
    recordSourceTrace(testInfo, {
      storyId: "CHQA-016",
      caseId: "TC-032",
      scenarioId: "TS-LLM-03",
      preconditions: "Ollama provider tests use a mocked connection failure.",
      testData: "Simulated connection error with private upstream details.",
    });
    expect(() => runBackendPython(ollamaSuite)).not.toThrow();
  });

  test("Missing Ollama model returns an actionable error @EPIC-04 @CHQA-016 @TC-033 @TS-LLM-04", async ({}, testInfo) => {
    recordSourceTrace(testInfo, {
      storyId: "CHQA-016",
      caseId: "TC-033",
      scenarioId: "TS-LLM-04",
      preconditions: "Ollama provider tests use a mocked HTTP 404 response.",
      testData: "Configured model llama3.2 and simulated missing-model response.",
    });
    expect(() => runBackendPython(ollamaSuite)).not.toThrow();
  });

  test("Provider timeout and malformed responses are rejected @EPIC-04 @CHQA-016 @TC-034 @TS-LLM-05", async ({}, testInfo) => {
    recordSourceTrace(testInfo, {
      storyId: "CHQA-016",
      caseId: "TC-034",
      scenarioId: "TS-LLM-05",
      preconditions: "Ollama provider tests use mocked timeout and invalid response bodies.",
      testData: "Simulated timeout, malformed JSON, and empty model output.",
    });
    expect(() => runBackendPython(ollamaSuite)).not.toThrow();
  });

  test("Selecting Ollama does not replace provider errors with a Mock answer @EPIC-04 @CHQA-016 @TC-035 @TS-LLM-06", async ({}, testInfo) => {
    recordSourceTrace(testInfo, {
      storyId: "CHQA-016",
      caseId: "TC-035",
      scenarioId: "TS-LLM-06",
      preconditions: "Ollama provider factory and mocked provider error tests are available.",
      testData: "Explicit Ollama configuration and provider error cases.",
    });
    const selectionCheck = [
      "-c",
      "from app.core.config import Settings; from app.providers.factory import create_chat_provider; from app.providers.ollama_provider import OllamaChatProvider; provider=create_chat_provider(Settings(llm_provider='ollama', ollama_base_url='http://127.0.0.1:11434', ollama_model='llama3.2')); assert isinstance(provider, OllamaChatProvider)",
    ];
    expect(() => runBackendPython(selectionCheck)).not.toThrow();
    expect(() => runBackendPython(ollamaSuite)).not.toThrow();
    testInfo.annotations.push({
      type: "partial-coverage",
      description: "Confirms factory selection and that mocked Ollama failures raise errors; live API fallback behavior is not exercised.",
    });
  });

  test("Mock provider output is deterministic and persisted with provider metadata @EPIC-04 @CHQA-017 @TC-036 @TS-LLM-07", async ({ api }, testInfo) => {
    recordSourceTrace(testInfo, {
      storyId: "CHQA-017",
      caseId: "TC-036",
      scenarioId: "TS-LLM-07",
      preconditions: "The isolated API is explicitly configured with the Mock provider.",
      testData: "The same prompt sent twice to separate conversations.",
    });
    expect(testEnvironment.provider).toBe("mock");
    const account = await createAuthenticatedTestUser(api);
    const firstConversation = await api.createConversation(account.token);
    const secondConversation = await api.createConversation(account.token);
    const firstId = ((await firstConversation.json()) as { id: number }).id;
    const secondId = ((await secondConversation.json()) as { id: number }).id;
    const prompt = "What is ChatQA Intelligence?";
    const first = (await (await api.sendMessage(account.token, firstId, prompt)).json()) as {
      assistant_message: { content: string; response_metadata: { provider: string } };
    };
    const second = (await (await api.sendMessage(account.token, secondId, prompt)).json()) as {
      assistant_message: { content: string; response_metadata: { provider: string } };
    };
    expect(first.assistant_message.content).toBe(second.assistant_message.content);
    expect(first.assistant_message.response_metadata.provider).toBe("deterministic-mock");
    expect(second.assistant_message.response_metadata.provider).toBe("deterministic-mock");
  });

  test("OpenAI-compatible provider suite uses mocked HTTP responses @EPIC-04 @CHQA-018 @TC-037 @TS-LLM-08", async ({}, testInfo) => {
    recordSourceTrace(testInfo, {
      storyId: "CHQA-018",
      caseId: "TC-037",
      scenarioId: "TS-LLM-08",
      preconditions: "The backend provider test environment is installed.",
      testData: "Mocked compatible endpoint responses and error conditions.",
    });
    expect(() => runBackendPython(["-m", "unittest", "discover", "-s", "tests", "-p", "test_openai_compatible.py"])).not.toThrow();
  });

  test("Provider timeout is returned as a safe retryable API failure @EPIC-04 @CHQA-016 @TC-066 @TRACEABILITY-GAP", async ({}, testInfo) => {
    recordSourceTrace(testInfo, {
      storyId: "CHQA-016",
      caseId: "TC-066",
      preconditions: "The backend route tests use a controlled provider that times out.",
      testData: "Simulated HTTP 504 and transactional rollback of the failed turn.",
    });
    expect(() => runBackendPython(["-m", "unittest", "discover", "-s", "tests", "-p", "test_chat_provider_routes.py"])).not.toThrow();
  });
});
