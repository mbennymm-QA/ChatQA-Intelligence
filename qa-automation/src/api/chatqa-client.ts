import type { APIRequestContext, APIResponse } from "@playwright/test";
import type { TestUser } from "../data/user-factory";

export interface LoginCredentials {
  email: string;
  password: string;
}

export interface RegistrationPayload extends TestUser {
  role?: string;
}

export class ChatQaClient {
  constructor(private readonly request: APIRequestContext) {}

  private authorization(token?: string): Record<string, string> | undefined {
    return token ? { Authorization: `Bearer ${token}` } : undefined;
  }

  register(user: RegistrationPayload): Promise<APIResponse> {
    return this.request.post("/api/auth/register", { data: user });
  }

  login(credentials: LoginCredentials): Promise<APIResponse> {
    return this.request.post("/api/auth/login", { data: credentials });
  }

  currentUser(token?: string): Promise<APIResponse> {
    return this.request.get("/api/auth/me", {
      headers: this.authorization(token),
    });
  }

  health(): Promise<APIResponse> {
    return this.request.get("/api/health");
  }

  listConversations(token: string, search?: string): Promise<APIResponse> {
    return this.request.get("/api/conversations", {
      headers: this.authorization(token),
      params: search === undefined ? undefined : { search },
    });
  }

  createConversation(token: string, title = "New conversation"): Promise<APIResponse> {
    return this.request.post("/api/conversations", {
      headers: this.authorization(token),
      data: { title },
    });
  }

  getConversation(token: string, conversationId: number): Promise<APIResponse> {
    return this.request.get(`/api/conversations/${conversationId}`, {
      headers: this.authorization(token),
    });
  }

  renameConversation(token: string, conversationId: number, title: string): Promise<APIResponse> {
    return this.request.patch(`/api/conversations/${conversationId}`, {
      headers: this.authorization(token),
      data: { title },
    });
  }

  deleteConversation(token: string, conversationId: number): Promise<APIResponse> {
    return this.request.delete(`/api/conversations/${conversationId}`, {
      headers: this.authorization(token),
    });
  }

  listMessages(token: string, conversationId: number): Promise<APIResponse> {
    return this.request.get(`/api/conversations/${conversationId}/messages`, {
      headers: this.authorization(token),
    });
  }

  sendMessage(token: string, conversationId: number, content: string): Promise<APIResponse> {
    return this.request.post(`/api/conversations/${conversationId}/messages`, {
      headers: this.authorization(token),
      data: { content },
    });
  }

  getProfile(token: string): Promise<APIResponse> {
    return this.request.get("/api/profile", { headers: this.authorization(token) });
  }

  updateProfile(token: string, payload: Record<string, unknown>): Promise<APIResponse> {
    return this.request.patch("/api/profile", {
      headers: this.authorization(token),
      data: payload,
    });
  }

  updateTheme(token: string, theme: string): Promise<APIResponse> {
    return this.request.put("/api/profile/settings", {
      headers: this.authorization(token),
      data: { theme },
    });
  }

  changePassword(token: string, currentPassword: string, newPassword: string): Promise<APIResponse> {
    return this.request.put("/api/profile/password", {
      headers: this.authorization(token),
      data: { current_password: currentPassword, new_password: newPassword },
    });
  }

  adminDashboard(token: string): Promise<APIResponse> {
    return this.request.get("/api/admin/dashboard", {
      headers: this.authorization(token),
    });
  }

  adminUsers(token: string, page = 1, pageSize = 100): Promise<APIResponse> {
    return this.request.get("/api/admin/users", {
      headers: this.authorization(token),
      params: { page, page_size: pageSize },
    });
  }

  adminConversations(token: string, page = 1, pageSize = 100): Promise<APIResponse> {
    return this.request.get("/api/admin/conversations", {
      headers: this.authorization(token),
      params: { page, page_size: pageSize },
    });
  }

  setUserStatus(token: string, userId: number, isActive: boolean): Promise<APIResponse> {
    return this.request.patch(`/api/admin/users/${userId}/status`, {
      headers: this.authorization(token),
      data: { is_active: isActive },
    });
  }
}
