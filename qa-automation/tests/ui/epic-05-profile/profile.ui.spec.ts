import { test, expect } from "../../../src/fixtures/base.fixture";
import { AuthPage } from "../../../src/pages/auth.page";
import { createAuthenticatedTestUser } from "../../../src/data/auth-helpers";
import { recordSourceTrace } from "../../../src/utils/traceability";
import type { Page } from "@playwright/test";

async function selectTheme(page: Page, name: RegExp): Promise<void> {
  const response = page.waitForResponse(
    (result) => result.url().endsWith("/api/profile/settings") && result.request().method() === "PUT",
  );
  await page.getByRole("button", { name }).click();
  expect((await response).status()).toBe(200);
}

test.describe("EPIC-05 Profile, Password & Preferences — UI", () => {
  test("Select Light, Dark, and System appearance options @EPIC-05 @CHQA-021 @TC-042 @TS-PREF-01", async ({ api, page }, testInfo) => {
    recordSourceTrace(testInfo, {
      storyId: "CHQA-021",
      caseId: "TC-042",
      scenarioId: "TS-PREF-01",
      preconditions: "A regular user is signed in and the Settings page is available.",
      testData: "Existing Light, Dark, and System appearance choices.",
    });
    const account = await createAuthenticatedTestUser(api);
    const auth = new AuthPage(page);
    await auth.openLogin();
    await auth.login(account.user);
    await page.getByRole("link", { name: "Settings" }).click();

    await selectTheme(page, /^Dark/);
    await expect(page.locator("html")).toHaveClass(/dark/);
    await selectTheme(page, /^Light/);
    await expect(page.locator("html")).not.toHaveClass(/dark/);
    await selectTheme(page, /^System/);
    const profile = (await (await api.getProfile(account.token)).json()) as { settings: { theme: string } };
    expect(profile.settings.theme).toBe("system");
  });

  test("Saved appearance is restored after sign-out and sign-in @EPIC-05 @CHQA-022 @TC-043 @TS-PREF-02", async ({ api, page }, testInfo) => {
    recordSourceTrace(testInfo, {
      storyId: "CHQA-022",
      caseId: "TC-043",
      scenarioId: "TS-PREF-02",
      preconditions: "A regular user can sign in and open Settings.",
      testData: "A generated account with the saved Dark preference.",
    });
    const account = await createAuthenticatedTestUser(api);
    const auth = new AuthPage(page);
    await auth.openLogin();
    await auth.login(account.user);
    await page.getByRole("link", { name: "Settings" }).click();
    await selectTheme(page, /^Dark/);
    await expect(page.locator("html")).toHaveClass(/dark/);
    await page.getByRole("link", { name: "Back to workspace" }).click();
    await page.getByRole("button", { name: "Sign out" }).click();

    await auth.login(account.user);
    await page.getByRole("link", { name: "Settings" }).click();
    await expect(page.locator("html")).toHaveClass(/dark/);
  });
});
