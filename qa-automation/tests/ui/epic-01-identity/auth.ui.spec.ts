import { test, expect } from "../../../src/fixtures/base.fixture";
import { testEnvironment } from "../../../src/config/env";
import { AuthPage } from "../../../src/pages/auth.page";
import { WorkspacePage } from "../../../src/pages/workspace.page";
import { createTestPassword, createTestUser } from "../../../src/data/user-factory";
import { recordSourceTrace } from "../../../src/utils/traceability";

test.describe("EPIC-01 Identity, Authentication & Access Control — UI", () => {
  test("Register with a unique email and compliant password @EPIC-01 @CHQA-001 @TC-001 @TS-AUTH-01", async ({ page }, testInfo) => {
    recordSourceTrace(testInfo, {
      storyId: "CHQA-001",
      caseId: "TC-001",
      scenarioId: "TS-AUTH-01",
      preconditions: "The registration page is available and the email is unique.",
      testData: "Generated email, full name, and compliant password.",
    });

    const user = createTestUser();
    const auth = new AuthPage(page);
    await auth.openRegistration();
    await auth.register(user);

    await expect(page).toHaveURL(/\/$/);
    await expect(new WorkspacePage(page).welcomeHeading).toBeVisible();
    await expect.poll(() => page.evaluate(() => localStorage.getItem("chatqa_token"))).not.toBeNull();
  });

  test("Duplicate email registration is rejected @EPIC-01 @CHQA-001 @TC-002 @TS-AUTH-02", async ({ api, page }, testInfo) => {
    recordSourceTrace(testInfo, {
      storyId: "CHQA-001",
      caseId: "TC-002",
      scenarioId: "TS-AUTH-02",
      preconditions: "An account already exists for the generated email address.",
      testData: "A generated account created through the registration API, then reused in the UI.",
    });

    const user = createTestUser();
    const setupResponse = await api.register(user);
    expect(setupResponse.status()).toBe(201);

    const auth = new AuthPage(page);
    await auth.openRegistration();
    await auth.register(user);

    await expect(auth.alert).toContainText("already exists");
    await expect(page).toHaveURL(/\/register$/);
  });

  test("Malformed email, missing name, and empty password are blocked by form validation @EPIC-01 @CHQA-001 @TC-003 @TS-AUTH-03", async ({ page }, testInfo) => {
    recordSourceTrace(testInfo, {
      storyId: "CHQA-001",
      caseId: "TC-003",
      scenarioId: "TS-AUTH-03",
      preconditions: "The registration page is available.",
      testData: "Generated valid values with one malformed or missing field per validation check.",
    });

    const auth = new AuthPage(page);
    const user = createTestUser();
    await auth.openRegistration();
    await auth.fillRegistration(user);

    await auth.email.fill("not-an-email");
    await auth.submitRegistration();
    await expect.poll(() => auth.email.evaluate((element) => (element as HTMLInputElement).validity.typeMismatch)).toBe(true);
    await expect(page).toHaveURL(/\/register$/);

    await auth.email.fill(user.email);
    await auth.fullName.fill("");
    await auth.submitRegistration();
    await expect.poll(() => auth.fullName.evaluate((element) => (element as HTMLInputElement).validity.valueMissing)).toBe(true);
    await expect(page).toHaveURL(/\/register$/);

    await auth.fullName.fill(user.full_name);
    await auth.password.fill("");
    await auth.submitRegistration();
    await expect.poll(() => auth.password.evaluate((element) => (element as HTMLInputElement).validity.valueMissing)).toBe(true);
    await expect(page).toHaveURL(/\/register$/);
  });

  test("Password lengths 7, 8, and 9 enforce the registration minimum @EPIC-01 @CHQA-001 @TC-004 @TS-AUTH-04", async ({ page }, testInfo) => {
    recordSourceTrace(testInfo, {
      storyId: "CHQA-001",
      caseId: "TC-004",
      scenarioId: "TS-AUTH-04",
      preconditions: "The registration page is available.",
      testData: "Generated unique users and random passwords with exact lengths 7, 8, and 9.",
    });

    const auth = new AuthPage(page);
    const shortUser = createTestUser({ password: createTestPassword(7) });
    await auth.openRegistration();
    await auth.fillRegistration(shortUser);
    await auth.submitRegistration();
    await expect.poll(() => auth.password.evaluate((element) => (element as HTMLInputElement).validity.tooShort)).toBe(true);
    await expect(page).toHaveURL(/\/register$/);

    const eightCharacterUser = createTestUser({ password: createTestPassword(8) });
    await auth.fillRegistration(eightCharacterUser);
    await auth.submitRegistration();
    await expect(new WorkspacePage(page).welcomeHeading).toBeVisible();

    await new WorkspacePage(page).signOut();
    await expect(page).toHaveURL(/\/login$/);

    const nineCharacterUser = createTestUser({ password: createTestPassword(9) });
    await auth.openRegistration();
    await auth.register(nineCharacterUser);
    await expect(new WorkspacePage(page).welcomeHeading).toBeVisible();
  });

  test("Sign in with valid credentials @EPIC-01 @CHQA-002 @TC-006 @TS-AUTH-06", async ({ api, page }, testInfo) => {
    recordSourceTrace(testInfo, {
      storyId: "CHQA-002",
      caseId: "TC-006",
      scenarioId: "TS-AUTH-06",
      preconditions: "A regular active account exists.",
      testData: "A generated account created through the registration API.",
    });

    const user = createTestUser();
    const setupResponse = await api.register(user);
    expect(setupResponse.status()).toBe(201);

    const auth = new AuthPage(page);
    await auth.openLogin();
    await auth.login(user);
    await expect(new WorkspacePage(page).welcomeHeading).toBeVisible();
  });

  test("Wrong password and unknown email are rejected @EPIC-01 @CHQA-002 @TC-007 @TS-AUTH-07", async ({ api, page }, testInfo) => {
    recordSourceTrace(testInfo, {
      storyId: "CHQA-002",
      caseId: "TC-007",
      scenarioId: "TS-AUTH-07",
      preconditions: "The login page is available; one generated account exists.",
      testData: "Generated account with a separate random wrong password and an unknown email.",
    });

    const user = createTestUser();
    const setupResponse = await api.register(user);
    expect(setupResponse.status()).toBe(201);

    const auth = new AuthPage(page);
    await auth.openLogin();
    await auth.login({ email: user.email, password: createTestPassword() });
    await expect(auth.alert).toContainText("Invalid email or password");

    await auth.login({ email: createTestUser().email, password: createTestPassword() });
    await expect(auth.alert).toContainText("Invalid email or password");
    await expect(page).toHaveURL(/\/login$/);
  });

  test("Disabled account cannot sign in @EPIC-01 @CHQA-002 @TC-008 @TS-AUTH-08", async ({ api, page }, testInfo) => {
    recordSourceTrace(testInfo, {
      storyId: "CHQA-002",
      caseId: "TC-008",
      scenarioId: "TS-AUTH-08",
      preconditions: "A test administrator is configured and the target account can be disabled through the admin API.",
      testData: "Generated administrator and target-user credentials.",
    });

    test.skip(
      !testEnvironment.adminEmail || !testEnvironment.adminPassword,
      "Requires a seeded E2E administrator or E2E_ADMIN_EMAIL/E2E_ADMIN_PASSWORD.",
    );

    const adminResponse = await api.login({
      email: testEnvironment.adminEmail,
      password: testEnvironment.adminPassword,
    });
    expect(adminResponse.status()).toBe(200);
    const admin = (await adminResponse.json()) as { access_token: string };

    const targetUser = createTestUser();
    const registration = await api.register(targetUser);
    expect(registration.status()).toBe(201);
    const createdUser = (await registration.json()) as { id: number };
    const disableResponse = await api.setUserStatus(admin.access_token, createdUser.id, false);
    expect(disableResponse.status()).toBe(200);

    const auth = new AuthPage(page);
    await auth.openLogin();
    await auth.login(targetUser);
    await expect(auth.alert).toContainText("This account is disabled");
    await expect(page).toHaveURL(/\/login$/);
  });

  test("Sign out clears the session and protects subsequent access @EPIC-01 @CHQA-004 @TC-010 @TS-AUTH-10", async ({ api, page }, testInfo) => {
    recordSourceTrace(testInfo, {
      storyId: "CHQA-004",
      caseId: "TC-010",
      scenarioId: "TS-AUTH-10",
      preconditions: "A regular active account exists and is signed in through the UI.",
      testData: "A generated account created through the registration API.",
    });

    const user = createTestUser();
    const setupResponse = await api.register(user);
    expect(setupResponse.status()).toBe(201);

    const auth = new AuthPage(page);
    await auth.openLogin();
    await auth.login(user);
    await expect.poll(() => page.evaluate(() => localStorage.getItem("chatqa_token"))).not.toBeNull();

    await new WorkspacePage(page).signOut();
    await expect(page).toHaveURL(/\/login$/);
    await expect.poll(() => page.evaluate(() => localStorage.getItem("chatqa_token"))).toBeNull();
    expect((await api.currentUser()).status()).toBe(401);
  });

  test("Regular user is redirected from admin UI and denied by admin API @EPIC-01 @CHQA-003 @TC-011 @TS-AUTH-11", async ({ api, page }, testInfo) => {
    recordSourceTrace(testInfo, {
      storyId: "CHQA-003",
      caseId: "TC-011",
      scenarioId: "TS-AUTH-11",
      preconditions: "A regular active account exists.",
      testData: "A generated regular account; no administrator credentials are needed.",
    });

    const user = createTestUser();
    const setupResponse = await api.register(user);
    expect(setupResponse.status()).toBe(201);

    const auth = new AuthPage(page);
    await auth.openLogin();
    await auth.login(user);
    await expect(new WorkspacePage(page).welcomeHeading).toBeVisible();

    const token = await page.evaluate(() => localStorage.getItem("chatqa_token"));
    expect(token).not.toBeNull();
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/$/);

    const adminResponse = await api.adminDashboard(token ?? "");
    expect(adminResponse.status()).toBe(403);
  });
});
