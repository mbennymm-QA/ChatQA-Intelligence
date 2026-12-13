import type { Locator, Page } from "@playwright/test";

export class WorkspacePage {
  readonly welcomeHeading: Locator;

  constructor(private readonly page: Page) {
    this.welcomeHeading = page.getByRole("heading", { name: "What would you like to explore?" });
  }

  async signOut(): Promise<void> {
    await this.page.getByRole("button", { name: "Sign out" }).click();
  }
}
