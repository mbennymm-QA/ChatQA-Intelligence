import { test, expect } from "../../../src/fixtures/base.fixture";
import { createAuthenticatedTestUser } from "../../../src/data/auth-helpers";
import { recordSourceTrace } from "../../../src/utils/traceability";

test.describe("EPIC-02 Conversation Lifecycle & Ownership — API", () => {
  test("Create and list an owned conversation @EPIC-02 @CHQA-005 @TC-012 @TS-CONV-01", async ({ api }, testInfo) => {
    recordSourceTrace(testInfo, {
      storyId: "CHQA-005",
      caseId: "TC-012",
      scenarioId: "TS-CONV-01",
      preconditions: "An authenticated regular test user.",
      testData: "A unique test user and a new conversation.",
    });

    const account = await createAuthenticatedTestUser(api);
    const created = await api.createConversation(account.token);
    expect(created.status()).toBe(201);
    const conversation = (await created.json()) as { id: number; title: string; message_count: number };
    expect(conversation.title).toBe("New conversation");
    expect(conversation.message_count).toBe(0);

    const listed = await api.listConversations(account.token);
    expect(listed.status()).toBe(200);
    expect((await listed.json()).map((item: { id: number }) => item.id)).toContain(conversation.id);
  });

  test("Activity in an older conversation moves it to the top of recent history @EPIC-02 @CHQA-005 @TC-013 @TS-CONV-02", async ({ api }, testInfo) => {
    recordSourceTrace(testInfo, {
      storyId: "CHQA-005",
      caseId: "TC-013",
      scenarioId: "TS-CONV-02",
      preconditions: "An authenticated user owns two conversations.",
      testData: "Two generated conversations; a message is sent to the older one.",
    });

    const account = await createAuthenticatedTestUser(api);
    const first = await api.createConversation(account.token, "Older conversation");
    const firstId = ((await first.json()) as { id: number }).id;
    const second = await api.createConversation(account.token, "Newer conversation");
    const secondId = ((await second.json()) as { id: number }).id;
    expect(firstId).not.toBe(secondId);

    expect((await api.sendMessage(account.token, firstId, "Update the older conversation")).status()).toBe(201);
    const list = (await (await api.listConversations(account.token)).json()) as Array<{ id: number }>;
    expect(list[0]?.id).toBe(firstId);
  });

  test("First message sets the conversation title from its first line @EPIC-02 @CHQA-006 @TC-014 @TS-CONV-03", async ({ api }, testInfo) => {
    recordSourceTrace(testInfo, {
      storyId: "CHQA-006",
      caseId: "TC-014",
      scenarioId: "TS-CONV-03",
      preconditions: "An authenticated user owns a new conversation.",
      testData: "A multiline first message with a unique first line.",
    });

    const account = await createAuthenticatedTestUser(api);
    const created = await api.createConversation(account.token);
    const id = ((await created.json()) as { id: number }).id;
    const content = "Title from first line\nSecond line is message content";
    expect((await api.sendMessage(account.token, id, content)).status()).toBe(201);

    const updated = (await (await api.getConversation(account.token, id)).json()) as { title: string };
    expect(updated.title).toBe("Title from first line");
  });

  test("Rename a conversation and find it by title query @EPIC-02 @CHQA-007 @TC-015 @TS-CONV-04", async ({ api }, testInfo) => {
    recordSourceTrace(testInfo, {
      storyId: "CHQA-007",
      caseId: "TC-015",
      scenarioId: "TS-CONV-04",
      preconditions: "An authenticated user owns a conversation.",
      testData: "A unique title renamed with surrounding whitespace.",
    });

    const account = await createAuthenticatedTestUser(api);
    const created = await api.createConversation(account.token);
    const id = ((await created.json()) as { id: number }).id;
    const renamed = await api.renameConversation(account.token, id, "  qa-search-target  ");
    expect(renamed.status()).toBe(200);
    expect(((await renamed.json()) as { title: string }).title).toBe("qa-search-target");

    const search = await api.listConversations(account.token, "search-target");
    expect((await search.json()).map((item: { id: number }) => item.id)).toContain(id);
  });

  test("Conversation search supports empty, partial, case-insensitive, and unmatched queries @EPIC-02 @CHQA-007 @TC-016 @TS-CONV-05", async ({ api }, testInfo) => {
    recordSourceTrace(testInfo, {
      storyId: "CHQA-007",
      caseId: "TC-016",
      scenarioId: "TS-CONV-05",
      preconditions: "An authenticated user owns two conversations with distinct titles.",
      testData: "Generated title fragments, case variants, and a query with no match.",
    });

    const account = await createAuthenticatedTestUser(api);
    const title = `Alpha-${Date.now()}`;
    await api.createConversation(account.token, title);
    await api.createConversation(account.token, "Unrelated conversation");

    expect((await (await api.listConversations(account.token, "")).json()).length).toBe(2);
    expect((await (await api.listConversations(account.token, title.slice(0, 5))).json()).length).toBe(1);
    expect((await (await api.listConversations(account.token, title.toUpperCase())).json()).length).toBe(1);
    expect((await (await api.listConversations(account.token, "no-such-title")).json()).length).toBe(0);
  });

  test("Another user cannot read, rename, or delete an owned conversation @EPIC-02 @CHQA-007 @TC-017 @TS-CONV-06", async ({ api }, testInfo) => {
    recordSourceTrace(testInfo, {
      storyId: "CHQA-007",
      caseId: "TC-017",
      scenarioId: "TS-CONV-06",
      preconditions: "Two distinct active users; User A owns the target conversation.",
      testData: "User B token and User A conversation ID.",
    });

    const owner = await createAuthenticatedTestUser(api);
    const other = await createAuthenticatedTestUser(api);
    const created = await api.createConversation(owner.token, "Private owner conversation");
    const id = ((await created.json()) as { id: number }).id;

    expect((await api.getConversation(other.token, id)).status()).toBe(404);
    expect((await api.renameConversation(other.token, id, "Unauthorized rename")).status()).toBe(404);
    expect((await api.deleteConversation(other.token, id)).status()).toBe(404);
    expect((await api.getConversation(owner.token, id)).status()).toBe(200);
  });

  test("Deleting a conversation removes access to its message history @EPIC-02 @CHQA-008 @TC-019 @TS-CONV-08", async ({ api }, testInfo) => {
    recordSourceTrace(testInfo, {
      storyId: "CHQA-008",
      caseId: "TC-019",
      scenarioId: "TS-CONV-08",
      preconditions: "An authenticated user owns a conversation with saved messages.",
      testData: "A generated conversation and one deterministic Mock exchange.",
    });

    const account = await createAuthenticatedTestUser(api);
    const created = await api.createConversation(account.token);
    const id = ((await created.json()) as { id: number }).id;
    expect((await api.sendMessage(account.token, id, "A message to delete")).status()).toBe(201);

    expect((await api.deleteConversation(account.token, id)).status()).toBe(204);
    expect((await api.getConversation(account.token, id)).status()).toBe(404);
    expect((await api.listMessages(account.token, id)).status()).toBe(404);
  });

  test("Supplemental cross-user access case leaves the owner’s conversation intact @EPIC-02 @CHQA-008 @TC-065 @TRACEABILITY-GAP", async ({ api }, testInfo) => {
    recordSourceTrace(testInfo, {
      storyId: "CHQA-008",
      caseId: "TC-065",
      preconditions: "Two users; User A owns a conversation with a message.",
      testData: "User B bearer token and User A conversation identifier.",
    });

    const owner = await createAuthenticatedTestUser(api);
    const other = await createAuthenticatedTestUser(api);
    const created = await api.createConversation(owner.token, "Owner-only record");
    const id = ((await created.json()) as { id: number }).id;
    await api.sendMessage(owner.token, id, "Owner-only message");

    expect((await api.getConversation(other.token, id)).status()).toBe(404);
    expect((await api.deleteConversation(other.token, id)).status()).toBe(404);
    const ownerMessages = (await (await api.listMessages(owner.token, id)).json()) as Array<{ content: string }>;
    expect(ownerMessages.map((message) => message.content)).toContain("Owner-only message");
  });
});
