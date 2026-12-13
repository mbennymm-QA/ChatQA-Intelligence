import { test, expect } from "../../../src/fixtures/base.fixture";
import { testEnvironment } from "../../../src/config/env";
import { createTestUser } from "../../../src/data/user-factory";
import { createExpiredUserToken } from "../../../src/utils/jwt";
import { recordSourceTrace } from "../../../src/utils/traceability";

test.describe("EPIC-01 Identity, Authentication & Access Control — API", () => {
  test("Registration cannot assign an administrator role @EPIC-01 @CHQA-001 @TC-005 @TS-AUTH-05", async ({ api }, testInfo) => {
    recordSourceTrace(testInfo, {
      storyId: "CHQA-001",
      caseId: "TC-005",
      scenarioId: "TS-AUTH-05",
      preconditions: "The API is running and a unique email address is used.",
      testData: "Generated user fields with an attempted role=admin field.",
    });

    const user = createTestUser();
    const response = await api.register({ ...user, role: "admin" });

    expect(response.status()).toBe(201);
    const createdUser = (await response.json()) as { role: string };
    expect(createdUser.role).toBe("user");
  });

  test("Protected current-user API rejects missing, malformed, and expired tokens @EPIC-01 @CHQA-003 @TC-009 @TS-AUTH-09", async ({ api }, testInfo) => {
    recordSourceTrace(testInfo, {
      storyId: "CHQA-003",
      caseId: "TC-009",
      scenarioId: "TS-AUTH-09",
      preconditions: "The API is running; no user account is needed for authentication rejection checks.",
      testData: "No token, malformed token, and an expired token signed with the isolated test key when available.",
    });

    const missingToken = await api.currentUser();
    const malformedToken = await api.currentUser("invalid.token.value");
    expect(missingToken.status()).toBe(401);
    expect(malformedToken.status()).toBe(401);

    if (testEnvironment.jwtSecret) {
      const expiredToken = createExpiredUserToken(testEnvironment.jwtSecret);
      const expiredResponse = await api.currentUser(expiredToken);
      expect(expiredResponse.status()).toBe(401);
    } else {
      testInfo.annotations.push({
        type: "coverage-gap",
        description: "Expired-token assertion requires E2E_JWT_SECRET matching the external test backend.",
      });
    }
  });

  test("Expired and malformed tokens are denied @EPIC-01 @CHQA-003 @TC-064 @TRACEABILITY-GAP", async ({ api }, testInfo) => {
    recordSourceTrace(testInfo, {
      storyId: "CHQA-003",
      caseId: "TC-064",
      preconditions: "The API is running with a known test-only JWT signing key.",
      testData: "Expired and malformed bearer tokens; no production credentials are used.",
    });

    test.skip(!testEnvironment.jwtSecret, "Requires E2E_JWT_SECRET matching the test backend.");
    const expiredToken = createExpiredUserToken(testEnvironment.jwtSecret);

    const expiredResponse = await api.currentUser(expiredToken);
    const malformedResponse = await api.currentUser("malformed-token");
    expect(expiredResponse.status()).toBe(401);
    expect(malformedResponse.status()).toBe(401);
  });
});
