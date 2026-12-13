import { test, expect } from "../../../src/fixtures/base.fixture";
import { AuthPage } from "../../../src/pages/auth.page";
import { createAuthenticatedTestUser } from "../../../src/data/auth-helpers";
import { recordSourceTrace } from "../../../src/utils/traceability";

function assistantPair(content: string) {
  const timestamp = new Date().toISOString();
  return {
    user_message: { id: 90001, sender_type: "user", content: "A UI test prompt", response_metadata: null, created_at: timestamp },
    assistant_message: { id: 90002, sender_type: "assistant", content, response_metadata: { provider: "deterministic-mock" }, created_at: timestamp },
  };
}

async function signIn(page: import("@playwright/test").Page, email: string, password: string): Promise<void> {
  const auth = new AuthPage(page);
  await auth.openLogin();
  await auth.login({ email, password });
}

test.describe("EPIC-03 Chat Messaging & Assistant Experience — UI", () => {
  test("Enter sends a message and Shift+Enter inserts a newline @EPIC-03 @CHQA-009 @TC-023 @TS-CHAT-04", async ({ api, page }, testInfo) => {
    recordSourceTrace(testInfo, {
      storyId: "CHQA-009",
      caseId: "TC-023",
      scenarioId: "TS-CHAT-04",
      preconditions: "A test user is signed in to the workspace.",
      testData: "A two-line prompt entered with Shift+Enter.",
    });
    const account = await createAuthenticatedTestUser(api);
    await signIn(page, account.user.email, account.user.password);

    const composer = page.getByRole("textbox", { name: "Write a message" });
    await composer.fill("First line");
    await composer.press("Shift+Enter");
    await composer.type("Second line");
    await expect(composer).toHaveValue("First line\nSecond line");
    await composer.press("Enter");
    await expect(page.getByText("First line\nSecond line", { exact: true })).toBeVisible();
    await expect(page.getByText("ChatQA assistant", { exact: true })).toBeVisible();
  });

  test("User and assistant messages remain visible after reload @EPIC-03 @CHQA-010 @TC-025 @TS-CHAT-06", async ({ api, page }, testInfo) => {
    recordSourceTrace(testInfo, {
      storyId: "CHQA-010",
      caseId: "TC-025",
      scenarioId: "TS-CHAT-06",
      preconditions: "A test user has an account; Mock provider is enabled.",
      testData: "A unique test prompt sent through the existing composer.",
    });
    const account = await createAuthenticatedTestUser(api);
    await signIn(page, account.user.email, account.user.password);
    const prompt = `Persistence check ${Date.now()}`;
    const composer = page.getByRole("textbox", { name: "Write a message" });
    await composer.fill(prompt);
    await page.getByRole("button", { name: "Send message" }).click();
    await expect(page.getByRole("main").locator("section").getByText(prompt, { exact: true })).toBeVisible();
    await expect(page.getByText("ChatQA assistant", { exact: true })).toBeVisible();

    await page.reload();
    await expect(page.getByRole("main").locator("section").getByText(prompt, { exact: true })).toBeVisible();
    await expect(page.getByText("ChatQA assistant", { exact: true })).toBeVisible();
  });

  test("Markdown and provider metadata render safely @EPIC-03 @CHQA-011 @TC-026 @TS-CHAT-07", async ({ api, page }, testInfo) => {
    recordSourceTrace(testInfo, {
      storyId: "CHQA-011",
      caseId: "TC-026",
      scenarioId: "TS-CHAT-07",
      preconditions: "A user is signed in; the UI receives a deterministic response payload.",
      testData: "A response containing a heading, emphasis, and safe provider metadata.",
    });
    const account = await createAuthenticatedTestUser(api);
    await signIn(page, account.user.email, account.user.password);
    await page.route("**/api/conversations/*/messages", async (route) => {
      if (route.request().method() !== "POST") {
        await route.continue();
        return;
      }
      await route.fulfill({
        status: 201,
        contentType: "application/json",
        body: JSON.stringify(assistantPair("## Safe heading\n\nA **bold** response.")),
      });
    });

    const composer = page.getByRole("textbox", { name: "Write a message" });
    await composer.fill("Render a formatted response");
    await page.getByRole("button", { name: "Send message" }).click();
    await expect(page.getByRole("heading", { name: "Safe heading", level: 2 })).toBeVisible();
    await expect(page.getByText("bold", { exact: true })).toBeVisible();
    await expect(page.getByText("Mock response", { exact: true })).toBeVisible();
  });

  test("Copy assistant response writes its text to the clipboard @EPIC-03 @CHQA-012 @TC-027 @TS-CHAT-08", async ({ api, page }, testInfo) => {
    recordSourceTrace(testInfo, {
      storyId: "CHQA-012",
      caseId: "TC-027",
      scenarioId: "TS-CHAT-08",
      preconditions: "A user is signed in and the browser clipboard permission is available.",
      testData: "A deterministic response with unique text.",
    });
    const account = await createAuthenticatedTestUser(api);
    await signIn(page, account.user.email, account.user.password);
    await page.context().grantPermissions(["clipboard-read", "clipboard-write"], { origin: "http://127.0.0.1:5174" });
    const composer = page.getByRole("textbox", { name: "Write a message" });
    await composer.fill("copy");
    await page.getByRole("button", { name: "Send message" }).click();
    const response = page.getByText(/You said: “copy”/);
    await expect(response).toBeVisible();
    await response.hover();
    await page.getByRole("button", { name: "Copy", exact: true }).click();
    await expect(page.getByRole("button", { name: "Copied" })).toBeVisible();
    await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toContain("You said: “copy”");
  });

  test("Retry a provider-failed message without persisting a duplicate @EPIC-03 @CHQA-013 @TC-028 @TS-CHAT-09", async ({ api, page }, testInfo) => {
    recordSourceTrace(testInfo, {
      storyId: "CHQA-013",
      caseId: "TC-028",
      scenarioId: "TS-CHAT-09",
      preconditions: "A user is signed in; the first message request is failed by a controlled browser test double.",
      testData: "One prompt; the first POST returns 503 and the retry reaches the Mock provider.",
    });
    const account = await createAuthenticatedTestUser(api);
    await signIn(page, account.user.email, account.user.password);
    let failFirstPost = true;
    await page.route("**/api/conversations/*/messages", async (route) => {
      if (route.request().method() === "POST" && failFirstPost) {
        failFirstPost = false;
        await route.fulfill({
          status: 503,
          contentType: "application/json",
          body: JSON.stringify({ error: { message: "Controlled provider outage", status: 503 } }),
        });
        return;
      }
      await route.continue();
    });

    const prompt = `retry-${Date.now()}`;
    const composer = page.getByRole("textbox", { name: "Write a message" });
    await composer.fill(prompt);
    await page.getByRole("button", { name: "Send message" }).click();
    await expect(page.getByRole("button", { name: "Retry message" })).toBeVisible();
    await page.getByRole("button", { name: "Retry message" }).click();
    await expect(page.getByRole("main").locator("section").getByText(prompt, { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Retry message" })).toHaveCount(0);
    await expect(page.getByText("ChatQA assistant", { exact: true })).toBeVisible();
    const created = (await (await api.listConversations(account.token)).json()) as Array<{ id: number }>;
    const messages = (await (await api.listMessages(account.token, created[0]!.id)).json()) as Array<{ content: string }>;
    expect(messages.filter((message) => message.content === prompt)).toHaveLength(1);
  });

  test("Suggested prompt starts a chat request @EPIC-03 @CHQA-013 @TC-029 @TS-CHAT-10", async ({ api, page }, testInfo) => {
    recordSourceTrace(testInfo, {
      storyId: "CHQA-013",
      caseId: "TC-029",
      scenarioId: "TS-CHAT-10",
      preconditions: "A user is signed in with no active conversation.",
      testData: "The existing “Plan a project” prompt suggestion.",
    });
    const account = await createAuthenticatedTestUser(api);
    await signIn(page, account.user.email, account.user.password);
    const suggestion = "Help me break a project into manageable steps";
    await page.getByRole("button", { name: new RegExp(suggestion) }).click();
    await expect(page.getByRole("main").locator("section").getByText(suggestion, { exact: true })).toBeVisible();
    await expect(page.getByText("ChatQA assistant", { exact: true })).toBeVisible();
  });
});
