import { test, expect } from "../../../src/fixtures/base.fixture";
import { testEnvironment } from "../../../src/config/env";
import { createAuthenticatedTestUser } from "../../../src/data/auth-helpers";
import { recordSourceTrace } from "../../../src/utils/traceability";

test.describe("EPIC-06 Administrator Workspace & User Governance — API", () => {
  test("Dashboard counts match paginated users and conversation message counts @EPIC-06 @CHQA-023 @TC-044 @TS-ADM-01", async ({ api }, testInfo) => {
    recordSourceTrace(testInfo, {
      storyId: "CHQA-023",
      caseId: "TC-044",
      scenarioId: "TS-ADM-01",
      preconditions: "An administrator is seeded in the isolated test database.",
      testData: "Dashboard totals compared with all users and conversations returned by the admin APIs.",
    });
    test.skip(!testEnvironment.adminEmail || !testEnvironment.adminPassword, "Requires a seeded test administrator.");
    const adminLogin = await api.login({ email: testEnvironment.adminEmail, password: testEnvironment.adminPassword });
    expect(adminLogin.status()).toBe(200);
    const admin = (await adminLogin.json()) as { access_token: string };
    const dashboard = (await (await api.adminDashboard(admin.access_token)).json()) as {
      total_users: number;
      total_conversations: number;
      total_messages: number;
    };
    const users = (await (await api.adminUsers(admin.access_token)).json()) as { total: number };
    const conversations = (await (await api.adminConversations(admin.access_token)).json()) as {
      total: number;
      items: Array<{ message_count: number }>;
    };
    expect(dashboard.total_users).toBe(users.total);
    expect(dashboard.total_conversations).toBe(conversations.total);
    expect(dashboard.total_messages).toBe(conversations.items.reduce((total, item) => total + item.message_count, 0));
  });

  test("Dashboard recent activity and users reflect created records @EPIC-06 @CHQA-023 @TC-045 @TS-ADM-02", async ({ api }, testInfo) => {
    recordSourceTrace(testInfo, {
      storyId: "CHQA-023",
      caseId: "TC-045",
      scenarioId: "TS-ADM-02",
      preconditions: "An administrator is seeded; a test user can create activity.",
      testData: "A generated user, conversation, and message with unique content.",
    });
    test.skip(!testEnvironment.adminEmail || !testEnvironment.adminPassword, "Requires a seeded test administrator.");
    const user = await createAuthenticatedTestUser(api);
    const conversation = await api.createConversation(user.token, "Admin activity test");
    const id = ((await conversation.json()) as { id: number }).id;
    const marker = `admin-activity-${Date.now()}`;
    expect((await api.sendMessage(user.token, id, marker)).status()).toBe(201);
    const login = await api.login({ email: testEnvironment.adminEmail, password: testEnvironment.adminPassword });
    const admin = (await login.json()) as { access_token: string };
    const dashboard = (await (await api.adminDashboard(admin.access_token)).json()) as {
      recent_activity: Array<{ content: string; user_name: string }>;
    };
    expect(dashboard.recent_activity.some((item) => item.content === marker && item.user_name === user.user.full_name)).toBe(true);
    const users = (await (await api.adminUsers(admin.access_token)).json()) as {
      items: Array<{ email: string; full_name: string }>;
    };
    expect(users.items[0]).toMatchObject({ email: user.user.email, full_name: user.user.full_name });
    testInfo.annotations.push({
      type: "partial-coverage",
      description: "Seed data includes a sample user message, so the empty-activity state is not reachable in this default fixture.",
    });
  });

  test("Admin user listing exposes fields and enable/disable changes login access @EPIC-06 @CHQA-024 @TC-046 @TS-ADM-03", async ({ api }, testInfo) => {
    recordSourceTrace(testInfo, {
      storyId: "CHQA-024",
      caseId: "TC-046",
      scenarioId: "TS-ADM-03",
      preconditions: "A seeded administrator and a regular account.",
      testData: "One generated regular user toggled disabled and enabled.",
    });
    const account = await createAuthenticatedTestUser(api);
    const login = await api.login({ email: testEnvironment.adminEmail, password: testEnvironment.adminPassword });
    expect(login.status()).toBe(200);
    const admin = (await login.json()) as { access_token: string };
    const users = (await (await api.adminUsers(admin.access_token)).json()) as {
      items: Array<{ id: number; email: string; role: string; is_active: boolean; created_at: string }>;
    };
    const listed = users.items.find((item) => item.id === account.userId);
    expect(listed).toMatchObject({ email: account.user.email, role: "user", is_active: true });
    expect(listed?.created_at).toBeTruthy();

    expect((await api.setUserStatus(admin.access_token, account.userId, false)).status()).toBe(200);
    expect((await api.login({ email: account.user.email, password: account.user.password })).status()).toBe(403);
    expect((await api.setUserStatus(admin.access_token, account.userId, true)).status()).toBe(200);
    expect((await api.login({ email: account.user.email, password: account.user.password })).status()).toBe(200);
  });

  test("Admin cannot disable self and regular users cannot access admin user APIs @EPIC-06 @CHQA-024 @TC-047 @TS-ADM-04", async ({ api }, testInfo) => {
    recordSourceTrace(testInfo, {
      storyId: "CHQA-024",
      caseId: "TC-047",
      scenarioId: "TS-ADM-04",
      preconditions: "A seeded administrator and a regular user.",
      testData: "Admin self-disable request and regular-user request to list admin accounts.",
    });
    const login = await api.login({ email: testEnvironment.adminEmail, password: testEnvironment.adminPassword });
    expect(login.status()).toBe(200);
    const admin = (await login.json()) as { access_token: string; user: { id: number } };
    expect((await api.setUserStatus(admin.access_token, admin.user.id, false)).status()).toBe(400);
    const regular = await createAuthenticatedTestUser(api);
    expect((await api.adminUsers(regular.token)).status()).toBe(403);
  });

  test("Admin conversation overview is read-only and contains metadata only @EPIC-06 @CHQA-025 @CHQA-026 @TC-048 @TS-ADM-05", async ({ api }, testInfo) => {
    recordSourceTrace(testInfo, {
      storyId: "CHQA-025",
      caseId: "TC-048",
      scenarioId: "TS-ADM-05",
      preconditions: "A seeded administrator; a regular user owns a conversation.",
      testData: "One generated conversation and its owner metadata.",
    });
    const user = await createAuthenticatedTestUser(api);
    const created = await api.createConversation(user.token, "Read-only admin record");
    const id = ((await created.json()) as { id: number }).id;
    const login = await api.login({ email: testEnvironment.adminEmail, password: testEnvironment.adminPassword });
    const admin = (await login.json()) as { access_token: string };
    const page = (await (await api.adminConversations(admin.access_token)).json()) as {
      items: Array<Record<string, unknown> & { id: number }>;
    };
    const record = page.items.find((item) => item.id === id);
    expect(record).toMatchObject({
      title: "Read-only admin record",
      owner_id: user.userId,
      owner_name: user.user.full_name,
      owner_email: user.user.email,
      message_count: 0,
    });
    expect(record).not.toHaveProperty("messages");
  });
});
