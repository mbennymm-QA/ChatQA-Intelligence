export interface User {
  id: number;
  email: string;
  full_name: string;
  role: "user" | "admin";
  is_active: boolean;
  created_at: string;
}

export interface UserSettings {
  theme: "light" | "dark" | "system";
}

export interface Profile {
  user: User;
  settings: UserSettings;
}

export interface TokenResponse {
  access_token: string;
  token_type: string;
  user: User;
}

export interface Conversation {
  id: number;
  title: string;
  created_at: string;
  updated_at: string;
  message_count: number;
}

export interface AdminConversation extends Conversation {
  owner_id: number;
  owner_name: string;
  owner_email: string;
}

export interface Message {
  id: number;
  sender_type: "user" | "assistant";
  content: string;
  response_metadata: Record<string, string> | null;
  created_at: string;
}

export interface MessagePair {
  user_message: Message;
  assistant_message: Message;
}

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  page_size: number;
}

export interface Dashboard {
  total_users: number;
  total_conversations: number;
  total_messages: number;
  recent_activity: {
    id: number;
    content: string;
    created_at: string;
    user_name: string;
    conversation_title: string;
  }[];
}

export interface ApiErrorShape {
  error?: {
    message?: string;
    status?: number;
    details?: { message?: string; type?: string; loc?: (string | number)[] }[];
  };
}

export interface ProviderStatus {
  status: "ok";
  llm_provider: "mock" | "ollama" | "openai_compatible";
  llm_model: string | null;
  llm_api_key_variable: "LLM_API_KEY" | null;
  llm_api_key_present: boolean;
  llm_api_key_empty: boolean;
  env_file_loaded: boolean;
}
