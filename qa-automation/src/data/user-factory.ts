import { randomBytes, randomUUID } from "node:crypto";

export interface TestUser {
  email: string;
  full_name: string;
  password: string;
}

const passwordAlphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";

export function createTestPassword(length = 24): string {
  const bytes = randomBytes(length);
  return Array.from(bytes, (byte) => passwordAlphabet[byte % passwordAlphabet.length]).join("");
}

export function createTestUser(overrides: Partial<TestUser> = {}): TestUser {
  const id = randomUUID();
  return {
    email: `qa-${id}@example.com`,
    full_name: `Playwright User ${id.slice(0, 8)}`,
    password: createTestPassword(),
    ...overrides,
  };
}
