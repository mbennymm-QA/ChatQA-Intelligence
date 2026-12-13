import { test, expect } from "../../../src/fixtures/base.fixture";
import { testEnvironment } from "../../../src/config/env";
import { createAuthenticatedTestUser } from "../../../src/data/auth-helpers";
import { runBackendPython } from "../../../src/utils/backend-process";
import { recordSourceTrace } from "../../../src/utils/traceability";

test.describe("EPIC-07 Persistence, Data Integrity & Migrations — API", () => {
  test("User, settings, conversation, messages, and response metadata persist @EPIC-07 @CHQA-027 @TC-049 @TS-DB-01", async ({ api }, testInfo) => {
    recordSourceTrace(testInfo, {
      storyId: "CHQA-027",
      caseId: "TC-049",
      scenarioId: "TS-DB-01",
      preconditions: "The isolated database is initialized and a user can register.",
      testData: "A generated account, Dark preference, conversation, and deterministic assistant reply.",
    });
    const account = await createAuthenticatedTestUser(api);
    expect((await api.updateTheme(account.token, "dark")).status()).toBe(200);
    const created = await api.createConversation(account.token, "Persistence record");
    const conversationId = ((await created.json()) as { id: number }).id;
    await api.sendMessage(account.token, conversationId, "Persist this response");

    const profile = (await (await api.getProfile(account.token)).json()) as {
      user: { email: string };
      settings: { theme: string };
    };
    const messages = (await (await api.listMessages(account.token, conversationId)).json()) as Array<{
      sender_type: string;
      content: string;
      response_metadata: { provider: string } | null;
    }>;
    expect(profile.user.email).toBe(account.user.email);
    expect(profile.settings.theme).toBe("dark");
    expect(messages).toHaveLength(2);
    expect(messages[0]).toMatchObject({ sender_type: "user", content: "Persist this response" });
    expect(messages[1]).toMatchObject({
      sender_type: "assistant",
      response_metadata: { provider: "deterministic-mock" },
    });
    testInfo.annotations.push({
      type: "partial-coverage",
      description: "Persistence is verified across fresh API requests; the backend process restart step is not performed.",
    });
  });

  test("Persistence remains available after a fresh login @EPIC-07 @CHQA-027 @TC-068 @TRACEABILITY-GAP", async ({ api }, testInfo) => {
    recordSourceTrace(testInfo, {
      storyId: "CHQA-027",
      caseId: "TC-068",
      preconditions: "A disposable account owns a conversation with a persisted message pair.",
      testData: "Generated account, conversation, assistant reply, and second authenticated session.",
    });
    const account = await createAuthenticatedTestUser(api);
    const created = await api.createConversation(account.token, "Fresh login persistence");
    const conversationId = ((await created.json()) as { id: number }).id;
    await api.updateTheme(account.token, "dark");
    await api.sendMessage(account.token, conversationId, "Survive a fresh login");

    const login = await api.login({ email: account.user.email, password: account.user.password });
    const newSession = (await login.json()) as { access_token: string };
    const profile = (await (await api.getProfile(newSession.access_token)).json()) as {
      settings: { theme: string };
    };
    const messages = (await (await api.listMessages(newSession.access_token, conversationId)).json()) as Array<{
      content: string;
      response_metadata: { provider: string } | null;
    }>;
    expect(profile.settings.theme).toBe("dark");
    expect(messages).toHaveLength(2);
    expect(messages[0]?.content).toBe("Survive a fresh login");
    expect(messages[1]?.response_metadata?.provider).toBe("deterministic-mock");
    testInfo.annotations.push({
      type: "partial-coverage",
      description: "Verifies persistence through a new authenticated session; the requested backend process restart is not performed.",
    });
  });

  test("Configured SQLite supports isolated account and conversation CRUD @EPIC-07 @CHQA-028 @TC-050 @TS-DB-02", async ({ api }, testInfo) => {
    recordSourceTrace(testInfo, {
      storyId: "CHQA-028",
      caseId: "TC-050",
      scenarioId: "TS-DB-02",
      preconditions: "The Playwright application is configured with its disposable SQLite database.",
      testData: "A generated user and conversation.",
    });
    test.skip(testEnvironment.databaseKind !== "sqlite", "This case validates the isolated SQLite profile.");
    const account = await createAuthenticatedTestUser(api);
    const created = await api.createConversation(account.token, "SQLite CRUD");
    expect(created.status()).toBe(201);
    const id = ((await created.json()) as { id: number }).id;
    expect((await api.renameConversation(account.token, id, "SQLite CRUD updated")).status()).toBe(200);
    const listed = (await (await api.listConversations(account.token, "updated")).json()) as Array<{ id: number; title: string }>;
    expect(listed).toContainEqual(expect.objectContaining({ id, title: "SQLite CRUD updated" }));
    expect((await api.deleteConversation(account.token, id)).status()).toBe(204);
  });

  test("PostgreSQL profile supports basic authenticated CRUD @EPIC-07 @CHQA-028 @TC-051 @TS-DB-03", async ({ api }, testInfo) => {
    recordSourceTrace(testInfo, {
      storyId: "CHQA-028",
      caseId: "TC-051",
      scenarioId: "TS-DB-03",
      preconditions: "An explicitly configured PostgreSQL-backed application is available.",
      testData: "A generated account and conversation.",
    });
    test.skip(testEnvironment.databaseKind.toLowerCase() !== "postgresql", "Requires E2E_EXTERNAL_APP=true and a PostgreSQL-backed test application.");
    const account = await createAuthenticatedTestUser(api);
    const created = await api.createConversation(account.token, "PostgreSQL CRUD");
    expect(created.status()).toBe(201);
    const id = ((await created.json()) as { id: number }).id;
    expect((await api.getConversation(account.token, id)).status()).toBe(200);
    expect((await api.deleteConversation(account.token, id)).status()).toBe(204);
  });

  test("Clean database is at an Alembic migration revision @EPIC-07 @CHQA-029 @TC-052 @TS-DB-04", async ({}, testInfo) => {
    recordSourceTrace(testInfo, {
      storyId: "CHQA-029",
      caseId: "TC-052",
      scenarioId: "TS-DB-04",
      preconditions: "The isolated backend applied migrations during server setup.",
      testData: "Current Alembic revision for the disposable SQLite database.",
    });
    test.skip(testEnvironment.externalApp || testEnvironment.databaseKind !== "sqlite", "Requires the isolated SQLite migration profile.");
    const currentRevision = runBackendPython(["-m", "alembic", "current"], {
      ...process.env,
      APP_ENV: "test",
      DATABASE_URL: testEnvironment.databaseUrl,
    });
    expect(currentRevision.trim()).toContain("0001_initial");
    testInfo.annotations.push({
      type: "partial-coverage",
      description: "Confirms the clean test database is migrated; upgrading an existing historical schema needs a dedicated migration fixture.",
    });
  });

  test("Deleting a conversation removes its message rows @EPIC-07 @CHQA-029 @TC-053 @TS-DB-05", async ({ api }, testInfo) => {
    recordSourceTrace(testInfo, {
      storyId: "CHQA-029",
      caseId: "TC-053",
      scenarioId: "TS-DB-05",
      preconditions: "A disposable SQLite database and authenticated test user.",
      testData: "One conversation with one user/assistant message pair.",
    });
    test.skip(testEnvironment.externalApp || testEnvironment.databaseKind !== "sqlite", "Direct cascade verification is limited to the isolated SQLite profile.");
    const account = await createAuthenticatedTestUser(api);
    const created = await api.createConversation(account.token, "Cascade verification");
    const conversationId = ((await created.json()) as { id: number }).id;
    expect((await api.sendMessage(account.token, conversationId, "Delete parent and children")).status()).toBe(201);
    expect((await api.deleteConversation(account.token, conversationId)).status()).toBe(204);
    const remaining = runBackendPython([
      "-c",
      `from sqlalchemy import create_engine, text; engine=create_engine(${JSON.stringify(testEnvironment.databaseUrl)}); connection=engine.connect(); count=connection.execute(text("SELECT COUNT(*) FROM messages WHERE conversation_id = ${conversationId}")).scalar_one(); print(count); connection.close(); engine.dispose()`,
    ], {
      ...process.env,
      DATABASE_URL: testEnvironment.databaseUrl,
    });
    expect(remaining.trim()).toBe("0");
  });
});
