import { test, expect } from "../../../src/fixtures/base.fixture";
import { createAuthenticatedTestUser } from "../../../src/data/auth-helpers";
import { recordSourceTrace } from "../../../src/utils/traceability";

test.describe("EPIC-03 Chat Messaging & Assistant Experience — API", () => {
  test("Send messages in new and existing conversations @EPIC-03 @CHQA-009 @TC-020 @TS-CHAT-01", async ({ api }, testInfo) => {
    recordSourceTrace(testInfo, {
      storyId: "CHQA-009",
      caseId: "TC-020",
      scenarioId: "TS-CHAT-01",
      preconditions: "An authenticated user; the configured deterministic Mock provider.",
      testData: "A generated conversation and two non-empty prompts.",
    });

    const account = await createAuthenticatedTestUser(api);
    const created = await api.createConversation(account.token);
    const firstId = ((await created.json()) as { id: number }).id;
    const first = await api.sendMessage(account.token, firstId, "A first message");
    expect(first.status()).toBe(201);
    const firstPair = (await first.json()) as {
      user_message: { content: string; sender_type: string };
      assistant_message: { content: string; sender_type: string; response_metadata: { provider: string } };
    };
    expect(firstPair.user_message).toMatchObject({ content: "A first message", sender_type: "user" });
    expect(firstPair.assistant_message.sender_type).toBe("assistant");
    expect(firstPair.assistant_message.content).not.toBe("");

    const second = await api.sendMessage(account.token, firstId, "A follow-up message");
    expect(second.status()).toBe(201);
  });

  test("Message lengths 19,999 and 20,000 are accepted; 20,001 is rejected @EPIC-03 @CHQA-009 @TC-021 @TS-CHAT-02", async ({ api }, testInfo) => {
    recordSourceTrace(testInfo, {
      storyId: "CHQA-009",
      caseId: "TC-021",
      scenarioId: "TS-CHAT-02",
      preconditions: "An authenticated user with the deterministic Mock provider.",
      testData: "Messages of exactly 19,999, 20,000, and 20,001 characters.",
    });

    const account = await createAuthenticatedTestUser(api);
    const created = await api.createConversation(account.token);
    const id = ((await created.json()) as { id: number }).id;
    expect((await api.sendMessage(account.token, id, "x".repeat(19_999))).status()).toBe(201);
    expect((await api.sendMessage(account.token, id, "y".repeat(20_000))).status()).toBe(201);
    expect((await api.sendMessage(account.token, id, "z".repeat(20_001))).status()).toBe(422);
    expect((await (await api.listMessages(account.token, id)).json()).length).toBe(4);
  });

  test("Exactly 20,000 characters are accepted without truncation @EPIC-03 @CHQA-009 @TC-061 @TRACEABILITY-GAP", async ({ api }, testInfo) => {
    recordSourceTrace(testInfo, {
      storyId: "CHQA-009",
      caseId: "TC-061",
      preconditions: "An authenticated user with the deterministic Mock provider.",
      testData: "A 20,000-character message.",
    });
    const account = await createAuthenticatedTestUser(api);
    const created = await api.createConversation(account.token);
    const id = ((await created.json()) as { id: number }).id;
    const content = "x".repeat(20_000);
    const response = await api.sendMessage(account.token, id, content);
    expect(response.status()).toBe(201);
    const messages = (await (await api.listMessages(account.token, id)).json()) as Array<{
      sender_type: string;
      content: string;
    }>;
    expect(messages.find((message) => message.sender_type === "user")?.content).toBe(content);
  });

  test("20,001 characters are rejected without partial persistence @EPIC-03 @CHQA-009 @TC-062 @TRACEABILITY-GAP", async ({ api }, testInfo) => {
    recordSourceTrace(testInfo, {
      storyId: "CHQA-009",
      caseId: "TC-062",
      preconditions: "An authenticated user owns an empty conversation.",
      testData: "A 20,001-character message.",
    });
    const account = await createAuthenticatedTestUser(api);
    const created = await api.createConversation(account.token);
    const id = ((await created.json()) as { id: number }).id;
    const response = await api.sendMessage(account.token, id, "z".repeat(20_001));
    expect(response.status()).toBe(422);
    expect(await (await api.listMessages(account.token, id)).json()).toEqual([]);
  });

  test("Blank and whitespace-only messages are rejected without persistence @EPIC-03 @CHQA-009 @TC-022 @TS-CHAT-03", async ({ api }, testInfo) => {
    recordSourceTrace(testInfo, {
      storyId: "CHQA-009",
      caseId: "TC-022",
      scenarioId: "TS-CHAT-03",
      preconditions: "An authenticated user owns an empty conversation.",
      testData: "Empty and whitespace-only message bodies.",
    });

    const account = await createAuthenticatedTestUser(api);
    const created = await api.createConversation(account.token);
    const id = ((await created.json()) as { id: number }).id;
    expect((await api.sendMessage(account.token, id, "")).status()).toBe(422);
    expect((await api.sendMessage(account.token, id, "   \n  ")).status()).toBe(422);
    expect((await (await api.listMessages(account.token, id)).json()).length).toBe(0);
  });

  test("Follow-up responses use prior conversation context @EPIC-03 @CHQA-010 @TC-024 @TS-CHAT-05", async ({ api }, testInfo) => {
    recordSourceTrace(testInfo, {
      storyId: "CHQA-010",
      caseId: "TC-024",
      scenarioId: "TS-CHAT-05",
      preconditions: "An authenticated user with the deterministic Mock provider.",
      testData: "Two prompts sent sequentially to the same conversation.",
    });

    const account = await createAuthenticatedTestUser(api);
    const created = await api.createConversation(account.token);
    const id = ((await created.json()) as { id: number }).id;
    await api.sendMessage(account.token, id, "First context turn");
    const response = await api.sendMessage(account.token, id, "Follow up with more detail");
    const pair = (await response.json()) as { assistant_message: { content: string } };
    expect(pair.assistant_message.content).toContain("Based on the conversation so far");
  });
});
