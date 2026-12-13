import { test, expect } from "../../../src/fixtures/base.fixture";
import { AuthPage } from "../../../src/pages/auth.page";
import { createAuthenticatedTestUser } from "../../../src/data/auth-helpers";
import { recordSourceTrace } from "../../../src/utils/traceability";

test.describe("EPIC-02 Conversation Lifecycle & Ownership — UI", () => {
  test("Create and select a conversation from recent history @EPIC-02 @CHQA-005 @TC-012 @TS-CONV-01", async ({ api, page }, testInfo) => {
    recordSourceTrace(testInfo, {
      storyId: "CHQA-005",
      caseId: "TC-012",
      scenarioId: "TS-CONV-01",
      preconditions: "A regular test user has an active account.",
      testData: "A generated test user and a new conversation.",
    });
    const account = await createAuthenticatedTestUser(api);
    await new AuthPage(page).openLogin();
    await new AuthPage(page).login(account.user);

    await page.getByRole("button", { name: "New conversation" }).first().click();
    await expect(page.getByRole("button", { name: "New conversation", exact: true })).toHaveCount(2);
    await page.getByRole("button", { name: "New conversation", exact: true }).last().click();
    await expect(page.getByRole("main").locator("header").getByText("New conversation", { exact: true }).first()).toBeVisible();
  });

  test("Canceling the delete dialog keeps the conversation in history @EPIC-02 @CHQA-008 @TC-018 @TS-CONV-07", async ({ api, page }, testInfo) => {
    recordSourceTrace(testInfo, {
      storyId: "CHQA-008",
      caseId: "TC-018",
      scenarioId: "TS-CONV-07",
      preconditions: "A user owns a saved conversation and is signed into the UI.",
      testData: "A generated conversation title; dismiss the existing browser confirmation dialog.",
    });
    const account = await createAuthenticatedTestUser(api);
    const title = `Cancel-delete-${Date.now()}`;
    await api.createConversation(account.token, title);

    const auth = new AuthPage(page);
    await auth.openLogin();
    await auth.login(account.user);
    await expect(page.getByRole("button", { name: title, exact: true })).toBeVisible();
    await page.getByRole("button", { name: `Conversation options for ${title}` }).click();
    page.once("dialog", async (dialog) => dialog.dismiss());
    await page.getByRole("button", { name: "Delete", exact: true }).click();
    await expect(page.getByRole("button", { name: title, exact: true })).toBeVisible();
  });
});
