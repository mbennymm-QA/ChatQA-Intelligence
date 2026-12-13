import { test, expect } from "../../../src/fixtures/base.fixture";
import { AuthPage } from "../../../src/pages/auth.page";
import { createAuthenticatedTestUser } from "../../../src/data/auth-helpers";
import { recordSourceTrace } from "../../../src/utils/traceability";

test.describe("EPIC-07 Persistence, Data Integrity & Migrations — UI", () => {
  test("Conversation messages remain visible after reload @EPIC-07 @CHQA-027 @TC-049 @TS-DB-01", async ({ api, page }, testInfo) => {
    recordSourceTrace(testInfo, {
      storyId: "CHQA-027",
      caseId: "TC-049",
      scenarioId: "TS-DB-01",
      preconditions: "A generated account is signed in to the isolated application.",
      testData: "A unique prompt and its deterministic Mock response.",
    });
    const account = await createAuthenticatedTestUser(api);
    const auth = new AuthPage(page);
    await auth.openLogin();
    await auth.login(account.user);
    const prompt = `persist-${Date.now()}`;
    const composer = page.getByRole("textbox", { name: "Write a message" });
    await composer.fill(prompt);
    await page.getByRole("button", { name: "Send message" }).click();
    await expect(page.getByRole("main").locator("section").getByText(prompt, { exact: true })).toBeVisible();
    await expect(page.getByText("ChatQA assistant", { exact: true })).toBeVisible();

    await page.reload();
    await expect(page.getByRole("main").locator("section").getByText(prompt, { exact: true })).toBeVisible();
    await expect(page.getByText("ChatQA assistant", { exact: true })).toBeVisible();
    testInfo.annotations.push({
      type: "partial-coverage",
      description: "Reload verifies persisted UI state; process-restart behavior is not exercised by this browser test.",
    });
  });
});
