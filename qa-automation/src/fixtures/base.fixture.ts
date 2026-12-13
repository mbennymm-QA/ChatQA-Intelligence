import { request as playwrightRequest, test as base } from "@playwright/test";
import type { APIRequestContext } from "@playwright/test";
import { ChatQaClient } from "../api/chatqa-client";
import { testEnvironment } from "../config/env";

interface AutomationFixtures {
  api: ChatQaClient;
}

export const test = base.extend<AutomationFixtures>({
  api: async ({}, use) => {
    let context: APIRequestContext | undefined;
    try {
      context = await playwrightRequest.newContext({ baseURL: testEnvironment.apiBaseUrl });
      await use(new ChatQaClient(context));
    } finally {
      await context?.dispose();
    }
  },
});

export { expect } from "@playwright/test";
