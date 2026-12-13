import { test, expect } from "../../../src/fixtures/base.fixture";
import { testEnvironment } from "../../../src/config/env";
import { AuthPage } from "../../../src/pages/auth.page";
import { createAuthenticatedTestUser } from "../../../src/data/auth-helpers";
import { recordSourceTrace } from "../../../src/utils/traceability";

async function signInAsAdmin(page: import("@playwright/test").Page): Promise<void> {
  const auth = new AuthPage(page);
  await auth.openLogin();
  await auth.login({
    email: testEnvironment.adminEmail,
    password: testEnvironment.adminPassword,
  });
  await expect(page.getByRole("link", { name: "Admin console" })).toBeVisible();
}

test.describe("EPIC-06 Administrator Workspace & User Governance — UI", () => {
  test("Admin dashboard displays the measured totals @EPIC-06 @CHQA-023 @TC-044 @TS-ADM-01", async ({ api, page }, testInfo) => {
    recordSourceTrace(testInfo, {
      storyId: "CHQA-023",
      caseId: "TC-044",
      scenarioId: "TS-ADM-01",
      preconditions: "A test administrator is seeded.",
      testData: "Dashboard counts from the isolated database.",
    });
    test.skip(!testEnvironment.adminEmail || !testEnvironment.adminPassword, "Requires a seeded test administrator.");
    const login = await api.login({ email: testEnvironment.adminEmail, password: testEnvironment.adminPassword });
    const admin = (await login.json()) as { access_token: string };
    const dashboard = (await (await api.adminDashboard(admin.access_token)).json()) as {
      total_users: number;
      total_conversations: number;
      total_messages: number;
    };

    await signInAsAdmin(page);
    await page.goto("/admin");
    await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();
    await expect(page.getByText("Registered users")).toBeVisible();
    await expect(page.getByText("Conversations", { exact: true }).last()).toBeVisible();
    await expect(page.getByText("Total messages")).toBeVisible();
    await expect(page.getByText(String(dashboard.total_users), { exact: true }).first()).toBeVisible();
    await expect(page.getByText(String(dashboard.total_conversations), { exact: true }).first()).toBeVisible();
    await expect(page.getByText(String(dashboard.total_messages), { exact: true }).first()).toBeVisible();
  });

  test("Admin conversations page exposes overview metadata without mutation controls @EPIC-06 @CHQA-025 @CHQA-026 @TC-048 @TS-ADM-05", async ({ api, page }, testInfo) => {
    recordSourceTrace(testInfo, {
      storyId: "CHQA-025",
      caseId: "TC-048",
      scenarioId: "TS-ADM-05",
      preconditions: "A test administrator and a regular user's conversation exist.",
      testData: "A generated conversation with owner and message-count metadata.",
    });
    test.skip(!testEnvironment.adminEmail || !testEnvironment.adminPassword, "Requires a seeded test administrator.");
    const owner = await createAuthenticatedTestUser(api);
    const title = `Admin overview ${Date.now()}`;
    await api.createConversation(owner.token, title);
    await signInAsAdmin(page);
    await page.goto("/admin/conversations");

    const row = page.getByRole("row").filter({ hasText: title });
    await expect(row).toContainText(owner.user.email);
    await expect(row).toContainText(owner.user.full_name);
    await expect(row.getByRole("button")).toHaveCount(0);
  });
});
