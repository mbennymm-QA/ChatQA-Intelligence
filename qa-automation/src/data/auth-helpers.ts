import type { ChatQaClient } from "../api/chatqa-client";
import { createTestUser } from "./user-factory";
import type { TestUser } from "./user-factory";

export interface AuthenticatedTestUser {
  user: TestUser;
  userId: number;
  token: string;
}

export async function createAuthenticatedTestUser(
  api: ChatQaClient,
  user = createTestUser(),
): Promise<AuthenticatedTestUser> {
  const registration = await api.register(user);
  if (registration.status() !== 201) {
    throw new Error(`Test user registration failed with HTTP ${registration.status()}.`);
  }
  const userRecord = (await registration.json()) as { id: number };
  const login = await api.login({ email: user.email, password: user.password });
  if (login.status() !== 200) {
    throw new Error(`Test user login failed with HTTP ${login.status()}.`);
  }
  const tokenResponse = (await login.json()) as { access_token: string };
  return { user, userId: userRecord.id, token: tokenResponse.access_token };
}
