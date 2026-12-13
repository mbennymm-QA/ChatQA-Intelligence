import { test, expect } from "../../../src/fixtures/base.fixture";
import { createAuthenticatedTestUser } from "../../../src/data/auth-helpers";
import { createTestPassword } from "../../../src/data/user-factory";
import { recordSourceTrace } from "../../../src/utils/traceability";

test.describe("EPIC-05 Profile, Password & Preferences — API", () => {
  test("Update profile name and verify it persists @EPIC-05 @CHQA-019 @TC-038 @TS-PROF-01", async ({ api }, testInfo) => {
    recordSourceTrace(testInfo, {
      storyId: "CHQA-019",
      caseId: "TC-038",
      scenarioId: "TS-PROF-01",
      preconditions: "An authenticated regular test user.",
      testData: "A generated replacement full name.",
    });
    const account = await createAuthenticatedTestUser(api);
    const updated = await api.updateProfile(account.token, { full_name: "Updated Playwright Name" });
    expect(updated.status()).toBe(200);
    expect(((await updated.json()) as { full_name: string }).full_name).toBe("Updated Playwright Name");
    const profile = (await (await api.getProfile(account.token)).json()) as { user: { full_name: string } };
    expect(profile.user.full_name).toBe("Updated Playwright Name");
  });

  test("Profile updates cannot change privileged user fields @EPIC-05 @CHQA-019 @TC-039 @TS-PROF-02", async ({ api }, testInfo) => {
    recordSourceTrace(testInfo, {
      storyId: "CHQA-019",
      caseId: "TC-039",
      scenarioId: "TS-PROF-02",
      preconditions: "An authenticated regular user.",
      testData: "Profile update includes attempted role and activation changes.",
    });
    const account = await createAuthenticatedTestUser(api);
    const response = await api.updateProfile(account.token, {
      full_name: "Updated Name",
      role: "admin",
      is_active: false,
    });
    expect(response.status()).toBe(200);
    expect(await response.json()).toMatchObject({ role: "user", is_active: true, full_name: "Updated Name" });
  });

  test("Change password with the correct current password @EPIC-05 @CHQA-020 @TC-040 @TS-PROF-03", async ({ api }, testInfo) => {
    recordSourceTrace(testInfo, {
      storyId: "CHQA-020",
      caseId: "TC-040",
      scenarioId: "TS-PROF-03",
      preconditions: "An authenticated active user.",
      testData: "Generated current and compliant new passwords.",
    });
    const account = await createAuthenticatedTestUser(api);
    const nextPassword = createTestPassword(16);
    expect((await api.changePassword(account.token, account.user.password, nextPassword)).status()).toBe(204);
    expect((await api.login({ email: account.user.email, password: account.user.password })).status()).toBe(401);
    expect((await api.login({ email: account.user.email, password: nextPassword })).status()).toBe(200);
  });

  test("Wrong current password and too-short password are rejected @EPIC-05 @CHQA-020 @TC-041 @TS-PROF-04", async ({ api }, testInfo) => {
    recordSourceTrace(testInfo, {
      storyId: "CHQA-020",
      caseId: "TC-041",
      scenarioId: "TS-PROF-04",
      preconditions: "An authenticated active user.",
      testData: "Incorrect current password and a 7-character new password.",
    });
    const account = await createAuthenticatedTestUser(api);
    expect((await api.changePassword(account.token, createTestPassword(), createTestPassword(16))).status()).toBe(400);
    expect((await api.changePassword(account.token, account.user.password, createTestPassword(7))).status()).toBe(422);
    expect((await api.login({ email: account.user.email, password: account.user.password })).status()).toBe(200);
  });

  test("Password minimum boundary rejects 7 characters and accepts 8 @EPIC-05 @CHQA-020 @TC-063 @TRACEABILITY-GAP", async ({ api }, testInfo) => {
    recordSourceTrace(testInfo, {
      storyId: "CHQA-020",
      caseId: "TC-063",
      preconditions: "An authenticated active user.",
      testData: "Seven- and eight-character candidate passwords.",
    });
    const account = await createAuthenticatedTestUser(api);
    expect((await api.changePassword(account.token, account.user.password, createTestPassword(7))).status()).toBe(422);
    const eightCharacters = createTestPassword(8);
    expect((await api.changePassword(account.token, account.user.password, eightCharacters)).status()).toBe(204);
    expect((await api.login({ email: account.user.email, password: eightCharacters })).status()).toBe(200);
  });

  test("Theme preferences remain isolated between users @EPIC-05 @CHQA-021 @TC-069 @TRACEABILITY-GAP", async ({ api }, testInfo) => {
    recordSourceTrace(testInfo, {
      storyId: "CHQA-021",
      caseId: "TC-069",
      preconditions: "Two independent active users.",
      testData: "User A selects dark; User B selects light.",
    });
    const userA = await createAuthenticatedTestUser(api);
    const userB = await createAuthenticatedTestUser(api);
    expect((await api.updateTheme(userA.token, "dark")).status()).toBe(200);
    expect((await api.updateTheme(userB.token, "light")).status()).toBe(200);

    const profileA = (await (await api.getProfile(userA.token)).json()) as { settings: { theme: string } };
    const profileB = (await (await api.getProfile(userB.token)).json()) as { settings: { theme: string } };
    expect(profileA.settings.theme).toBe("dark");
    expect(profileB.settings.theme).toBe("light");
  });
});
