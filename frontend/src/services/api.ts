import axios from "axios";
import type {
  AdminConversation,
  Conversation,
  Dashboard,
  Message,
  MessagePair,
  Paginated,
  Profile,
  ProviderStatus,
  TokenResponse,
  User,
  UserSettings,
} from "../types";

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || "",
  headers: { "Content-Type": "application/json" },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("chatqa_token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

export function errorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const body = error.response?.data as { error?: { message?: string }; detail?: string } | undefined;
    return body?.error?.message || body?.detail || error.message || "Something went wrong. Please try again.";
  }
  return error instanceof Error ? error.message : "Something went wrong. Please try again.";
}

export const authApi = {
  register: async (data: { email: string; full_name: string; password: string }) =>
    (await api.post<User>("/api/auth/register", data)).data,
  login: async (data: { email: string; password: string }) =>
    (await api.post<TokenResponse>("/api/auth/login", data)).data,
  me: async () => (await api.get<User>("/api/auth/me")).data,
};

export const systemApi = {
  health: async () => (await api.get<ProviderStatus>("/api/health")).data,
};

export const conversationApi = {
  list: async (search = "") =>
    (await api.get<Conversation[]>("/api/conversations", { params: search ? { search } : undefined })).data,
  create: async () => (await api.post<Conversation>("/api/conversations", { title: "New conversation" })).data,
  rename: async (id: number, title: string) =>
    (await api.patch<Conversation>(`/api/conversations/${id}`, { title })).data,
  remove: async (id: number) => api.delete(`/api/conversations/${id}`),
  messages: async (id: number) =>
    (await api.get<Message[]>(`/api/conversations/${id}/messages`)).data,
  send: async (id: number, content: string) =>
    (await api.post<MessagePair>(`/api/conversations/${id}/messages`, { content })).data,
};

export const profileApi = {
  get: async () => (await api.get<Profile>("/api/profile")).data,
  updateName: async (full_name: string) => (await api.patch<User>("/api/profile", { full_name })).data,
  updateTheme: async (theme: UserSettings["theme"]) =>
    (await api.put<UserSettings>("/api/profile/settings", { theme })).data,
  changePassword: async (current_password: string, new_password: string) =>
    api.put("/api/profile/password", { current_password, new_password }),
};

export const adminApi = {
  dashboard: async () => (await api.get<Dashboard>("/api/admin/dashboard")).data,
  users: async (page = 1) =>
    (await api.get<Paginated<User>>("/api/admin/users", { params: { page, page_size: 50 } })).data,
  conversations: async (page = 1) =>
    (await api.get<Paginated<AdminConversation>>("/api/admin/conversations", { params: { page, page_size: 50 } })).data,
  setUserStatus: async (id: number, is_active: boolean) =>
    (await api.patch<User>(`/api/admin/users/${id}/status`, { is_active })).data,
};
