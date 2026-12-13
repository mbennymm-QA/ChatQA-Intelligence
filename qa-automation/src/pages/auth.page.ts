import type { Locator, Page } from "@playwright/test";
import type { TestUser } from "../data/user-factory";

export class AuthPage {
  readonly fullName: Locator;
  readonly email: Locator;
  readonly password: Locator;
  readonly alert: Locator;

  constructor(private readonly page: Page) {
    this.fullName = page.getByLabel("Full name");
    this.email = page.getByLabel("Email address");
    this.password = page.getByRole("textbox", { name: /^Password/ });
    this.alert = page.getByRole("alert");
  }

  async openLogin(): Promise<void> {
    await this.page.goto("/login");
  }

  async openRegistration(): Promise<void> {
    await this.page.goto("/register");
  }

  async fillRegistration(user: TestUser): Promise<void> {
    await this.fullName.fill(user.full_name);
    await this.email.fill(user.email);
    await this.password.fill(user.password);
  }

  async submitRegistration(): Promise<void> {
    await this.page.getByRole("button", { name: "Create account" }).click();
  }

  async register(user: TestUser): Promise<void> {
    await this.fillRegistration(user);
    await this.submitRegistration();
  }

  async fillLogin(credentials: Pick<TestUser, "email" | "password">): Promise<void> {
    await this.email.fill(credentials.email);
    await this.password.fill(credentials.password);
  }

  async submitLogin(): Promise<void> {
    await this.page.getByRole("button", { name: "Sign in" }).click();
  }

  async login(credentials: Pick<TestUser, "email" | "password">): Promise<void> {
    await this.fillLogin(credentials);
    await this.submitLogin();
  }
}
