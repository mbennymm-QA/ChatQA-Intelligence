import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  Menu,
  MessageCircle,
  RefreshCw,
  Sparkles,
  X,
} from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { AppSidebar } from "../components/AppSidebar";
import { Toast } from "../components/Toast";
import type { ToastMessage } from "../components/Toast";
import { conversationApi, errorMessage, systemApi } from "../services/api";
import type { Conversation, Message, MessagePair, ProviderStatus } from "../types";
import { formatDate, initials } from "../utils/format";
import { useAuth } from "../contexts/AuthContext";

type ChatMessage = Message & { localKey?: string; failed?: boolean; pending?: boolean };

export function ChatPage() {
  const { user } = useAuth();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<number | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [search, setSearch] = useState("");
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [providerStatus, setProviderStatus] = useState<ProviderStatus | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const skipLoadRef = useRef<number | null>(null);
  const userChangedConversationRef = useRef(false);
  const activeIdRef = useRef<number | null>(null);

  useEffect(() => {
    let active = true;
    systemApi.health()
      .then((status) => {
        if (active) setProviderStatus(status);
      })
      .catch((error: unknown) => {
        if (active) {
          setProviderStatus(null);
          setToast({ type: "error", text: `Could not load AI provider mode: ${errorMessage(error)}` });
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const loadConversations = useCallback(async (query: string) => {
    try {
      const result = await conversationApi.list(query);
      setConversations(result);
      if (!query.trim() && !activeId && !userChangedConversationRef.current && result.length > 0) {
        activeIdRef.current = result[0].id;
        setActiveId(result[0].id);
      }
    } catch (error) {
      setToast({ type: "error", text: errorMessage(error) });
    }
  }, [activeId]);

  useEffect(() => {
    const timer = window.setTimeout(() => void loadConversations(search), 180);
    return () => window.clearTimeout(timer);
  }, [loadConversations, search]);

  useEffect(() => {
    activeIdRef.current = activeId;
  }, [activeId]);

  useEffect(() => {
    if (!activeId) {
      setMessages([]);
      return;
    }
    if (skipLoadRef.current === activeId) {
      skipLoadRef.current = null;
      return;
    }
    let active = true;
    setLoadingMessages(true);
    conversationApi.messages(activeId)
      .then((result) => {
        if (active) setMessages(result);
      })
      .catch((error: unknown) => {
        if (active) {
          setToast({ type: "error", text: errorMessage(error) });
          setMessages([]);
        }
      })
      .finally(() => {
        if (active) setLoadingMessages(false);
      });
    return () => {
      active = false;
    };
  }, [activeId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, sending]);

  const createConversation = async () => {
    try {
      const created = await conversationApi.create();
      setConversations((current) => [created, ...current]);
      userChangedConversationRef.current = true;
      activeIdRef.current = created.id;
      setActiveId(created.id);
      setSearch("");
      setMessages([]);
      setSidebarOpen(false);
      inputRef.current?.focus();
    } catch (error) {
      setToast({ type: "error", text: errorMessage(error) });
    }
  };

  const renameConversation = async (conversation: Conversation) => {
    const title = window.prompt("Rename conversation", conversation.title);
    if (title === null || !title.trim()) return;
    try {
      const updated = await conversationApi.rename(conversation.id, title.trim());
      setConversations((current) => current.map((item) => item.id === updated.id ? updated : item));
    } catch (error) {
      setToast({ type: "error", text: errorMessage(error) });
    }
  };

  const deleteConversation = async (conversation: Conversation) => {
    if (!window.confirm(`Delete “${conversation.title}”? This cannot be undone.`)) return;
    try {
      await conversationApi.remove(conversation.id);
      setConversations((current) => current.filter((item) => item.id !== conversation.id));
      if (activeId === conversation.id) {
        activeIdRef.current = null;
        setActiveId(null);
        setMessages([]);
      }
      setToast({ type: "success", text: "Conversation deleted." });
    } catch (error) {
      setToast({ type: "error", text: errorMessage(error) });
    }
  };

  const deliver = async (conversationId: number, content: string, localKey: string) => {
    setSending(true);
    try {
      const pair = await conversationApi.send(conversationId, content);
      if (activeIdRef.current === conversationId) {
        setMessages((current) => replacePending(current, localKey, pair));
      }
      await loadConversations(search);
    } catch (error) {
      setMessages((current) => current.map((message) =>
        message.localKey === localKey ? { ...message, failed: true, pending: false } : message,
      ));
      setToast({ type: "error", text: errorMessage(error) });
    } finally {
      setSending(false);
    }
  };

  const send = async (contentOverride?: string) => {
    const content = (contentOverride ?? draft).trim();
    if (!content || sending) return;
    setDraft("");
    let conversationId = activeId;
    if (!conversationId) {
      try {
        const created = await conversationApi.create();
        conversationId = created.id;
        skipLoadRef.current = created.id;
        userChangedConversationRef.current = true;
        activeIdRef.current = created.id;
        setConversations((current) => [created, ...current]);
        setActiveId(created.id);
        setSearch("");
      } catch (error) {
        setDraft(content);
        setToast({ type: "error", text: errorMessage(error) });
        return;
      }
    }
    const localKey = `pending-${Date.now()}`;
    const pending: ChatMessage = {
      id: -Date.now(),
      localKey,
      sender_type: "user",
      content,
      response_metadata: null,
      created_at: new Date().toISOString(),
      pending: true,
    };
    setMessages((current) => [...current, pending]);
    await deliver(conversationId, content, localKey);
  };

  const retry = (message: ChatMessage) => {
    setMessages((current) => current.filter((item) => item.localKey !== message.localKey));
    void send(message.content);
  };

  const copyMessage = async (message: Message) => {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopiedId(message.id);
      window.setTimeout(() => setCopiedId(null), 1500);
    } catch {
      setToast({ type: "error", text: "Could not copy this response to the clipboard." });
    }
  };

  const activeConversation = conversations.find((item) => item.id === activeId);

  return (
    <div className="flex h-screen overflow-hidden bg-white text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {sidebarOpen && <button aria-label="Close navigation overlay" onClick={() => setSidebarOpen(false)} className="fixed inset-0 z-30 bg-slate-950/30 md:hidden" />}
      <div className={`fixed inset-y-0 left-0 z-40 transition-transform md:relative md:translate-x-0 ${sidebarOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"}`}>
        <AppSidebar
          conversations={conversations}
          activeId={activeId}
          search={search}
          onSearch={setSearch}
          onSelect={(id) => {
            userChangedConversationRef.current = true;
            activeIdRef.current = id;
            setActiveId(id);
          }}
          onNew={() => void createConversation()}
          onRename={(conversation) => void renameConversation(conversation)}
          onDelete={(conversation) => void deleteConversation(conversation)}
          onCloseMobile={() => setSidebarOpen(false)}
        />
      </div>

      <main className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-[72px] shrink-0 items-center justify-between border-b border-slate-100 px-4 md:px-8 dark:border-slate-800">
          <div className="flex min-w-0 items-center gap-3">
            <button aria-label="Open navigation" onClick={() => setSidebarOpen(true)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 md:hidden dark:hover:bg-slate-800">
              <Menu size={19} />
            </button>
            <div className="hidden items-center gap-2 text-xs text-slate-400 sm:flex">
              <span>Workspace</span><span>/</span><span className="max-w-[260px] truncate font-medium text-slate-700 dark:text-slate-200">{activeConversation?.title || "New conversation"}</span>
            </div>
            <div className="text-sm font-semibold sm:hidden">{activeConversation?.title || "Chat workspace"}</div>
          </div>
          <div className="flex items-center gap-3">
            <span
              title={providerStatus?.llm_model ? `Model: ${providerStatus.llm_model}` : undefined}
              className={`inline-flex max-w-[135px] items-center truncate rounded-full border px-2 py-1.5 text-[10px] font-medium sm:max-w-none sm:px-3 sm:text-[11px] ${
                providerStatus?.llm_provider === "mock"
                  ? "border-blue-100 bg-blue-50 text-brand-700 dark:border-blue-900 dark:bg-blue-950/50 dark:text-blue-300"
                  : providerStatus
                    ? "border-emerald-100 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300"
                    : "border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400"
              }`}
            >
              <Sparkles size={13} className="mr-1.5 shrink-0" /> {providerModeLabel(providerStatus)}
            </span>
            <div className="grid h-8 w-8 place-items-center rounded-full bg-violet-100 text-[11px] font-semibold text-violet-700 dark:bg-violet-950 dark:text-violet-300">{user ? initials(user.full_name) : "?"}</div>
          </div>
        </header>

        <section className="relative flex min-h-0 flex-1 flex-col">
          {messages.length === 0 && !loadingMessages ? (
            <div className="flex flex-1 flex-col items-center justify-center px-5 pb-12 text-center">
              <div className="mb-6 grid h-14 w-14 place-items-center rounded-2xl bg-brand-50 text-brand-600 dark:bg-blue-950 dark:text-blue-300"><MessageCircle size={25} /></div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-[0.16em] text-brand-600">Your thinking space</p>
              <h1 className="max-w-xl text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl dark:text-white">What would you like to explore?</h1>
              <p className="mt-3 max-w-md text-sm leading-6 text-slate-500">Ask a question, work through an idea, or start with one of these suggestions.</p>
              <div className="mt-8 grid w-full max-w-2xl gap-3 sm:grid-cols-2">
                {[
                  ["Plan a project", "Help me break a project into manageable steps"],
                  ["Explore an idea", "I have an idea I’d like to think through"],
                  ["Improve quality", "What makes a useful quality strategy?"],
                  ["Get oriented", "What can I do in this workspace?"],
                ].map(([title, prompt]) => (
                  <button key={title} onClick={() => void send(prompt)} className="rounded-xl border border-slate-200 bg-white p-4 text-left transition hover:border-brand-300 hover:bg-blue-50/40 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-blue-800 dark:hover:bg-slate-900">
                    <span className="block text-sm font-semibold text-slate-800 dark:text-slate-100">{title}</span>
                    <span className="mt-1 block text-xs text-slate-500">{prompt}</span>
                  </button>
                ))}
              </div>
              <p className="mt-8 text-[11px] text-slate-400">Responses use the provider configured on the server.</p>
            </div>
          ) : (
            <div className="flex-1 overflow-y-auto px-4 py-8 sm:px-8">
              <div className="mx-auto max-w-3xl space-y-8">
                {loadingMessages && <div className="text-center text-xs text-slate-400">Loading conversation…</div>}
                {messages.map((message) => (
                  <div key={message.localKey || message.id} className={`group flex gap-3 ${message.sender_type === "user" ? "flex-row-reverse" : ""}`}>
                    <div className={`mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full text-[10px] font-bold ${
                      message.sender_type === "user" ? "bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300" : "bg-brand-600 text-white"
                    }`}>
                      {message.sender_type === "user" ? initials(user?.full_name || "You") : <Sparkles size={15} />}
                    </div>
                    <div className={`min-w-0 max-w-[88%] sm:max-w-[82%] ${message.sender_type === "user" ? "text-right" : ""}`}>
                      <div className={`mb-1.5 flex items-center gap-2 text-[11px] text-slate-400 ${message.sender_type === "user" ? "justify-end" : ""}`}>
                        <span className="font-semibold text-slate-600 dark:text-slate-300">{message.sender_type === "user" ? "You" : "ChatQA assistant"}</span>
                        <span>{formatDate(message.created_at)}</span>
                        {message.sender_type === "assistant" && message.response_metadata?.provider && (
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] dark:bg-slate-800">
                            {responseProviderLabel(message.response_metadata.provider)}
                          </span>
                        )}
                        {message.pending && <span>Sending…</span>}
                      </div>
                      <div className={`rounded-2xl px-4 py-3.5 text-left text-sm leading-7 ${
                        message.sender_type === "user"
                          ? "rounded-tr-sm bg-brand-600 text-white"
                          : "rounded-tl-sm border border-slate-100 bg-[#f8f9fc] text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
                      } ${message.failed ? "border border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-200" : ""}`}>
                        {message.sender_type === "assistant" ? (
                          <div className="markdown-body"><ReactMarkdown remarkPlugins={[remarkGfm]}>{message.content}</ReactMarkdown></div>
                        ) : <p className="whitespace-pre-wrap">{message.content}</p>}
                      </div>
                      {message.failed ? (
                        <button onClick={() => retry(message)} className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-rose-600 hover:text-rose-700"><RefreshCw size={13} /> Retry message</button>
                      ) : message.sender_type === "assistant" && !message.pending ? (
                        <button onClick={() => void copyMessage(message)} className="mt-2 inline-flex items-center gap-1.5 rounded px-1 text-[11px] text-slate-400 opacity-0 transition hover:text-slate-700 group-hover:opacity-100 focus:opacity-100 dark:hover:text-slate-200">
                          {copiedId === message.id ? <Check size={13} /> : <Copy size={13} />}{copiedId === message.id ? "Copied" : "Copy"}
                        </button>
                      ) : null}
                    </div>
                  </div>
                ))}
                {sending && <div className="flex items-center gap-3 text-xs text-slate-400"><div className="grid h-8 w-8 place-items-center rounded-full bg-brand-600 text-white"><Sparkles size={15} /></div><span className="typing-dots">Thinking</span></div>}
                <div ref={bottomRef} />
              </div>
            </div>
          )}

          <div className="shrink-0 px-4 pb-4 pt-2 sm:px-8 sm:pb-6">
            <div className="mx-auto max-w-3xl">
              <div className="rounded-2xl border border-slate-200 bg-white p-2 shadow-soft transition focus-within:border-brand-300 focus-within:ring-4 focus-within:ring-brand-50 dark:border-slate-700 dark:bg-slate-900 dark:focus-within:ring-blue-950">
                <textarea
                  ref={inputRef}
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && !event.shiftKey) {
                      event.preventDefault();
                      void send();
                    }
                  }}
                  rows={2}
                  maxLength={20_000}
                  placeholder="Message ChatQA… (Enter to send, Shift+Enter for a new line)"
                  aria-label="Write a message"
                  className="max-h-40 min-h-[58px] w-full resize-y border-0 bg-transparent px-3 py-2 text-sm leading-6 outline-none placeholder:text-slate-400 focus:ring-0 dark:text-slate-100"
                />
                <div className="flex items-center justify-between px-2 pb-1">
                  <span className="text-[10px] text-slate-400">{draft.length > 0 ? `${draft.length.toLocaleString()} / 20,000` : "The assistant can make mistakes. Check important information."}</span>
                  <div className="flex items-center gap-1">
                    {draft && <button onClick={() => setDraft("")} aria-label="Clear message" className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"><X size={15} /></button>}
                    <button disabled={!draft.trim() || sending} onClick={() => void send()} aria-label="Send message" className="grid h-9 w-9 place-items-center rounded-xl bg-brand-600 text-white transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400 dark:disabled:bg-slate-700">
                      {sending ? <ArrowDown size={17} className="animate-bounce" /> : <ArrowUp size={18} />}
                    </button>
                  </div>
                </div>
              </div>
              <p className="mt-2 text-center text-[10px] text-slate-400">ChatQA Intelligence · server-configured assistant</p>
            </div>
          </div>
        </section>
      </main>
      {toast && <Toast toast={toast} onClose={() => setToast(null)} />}
    </div>
  );
}

function replacePending(messages: ChatMessage[], localKey: string, pair: MessagePair): ChatMessage[] {
  const withoutPending = messages.filter((message) => message.localKey !== localKey);
  return [...withoutPending, pair.user_message, pair.assistant_message];
}

function providerModeLabel(status: ProviderStatus | null): string {
  if (!status) return "AI mode unavailable";
  if (status.llm_provider === "mock") return "Mock mode";
  if (status.llm_provider === "ollama") return "Local AI · Ollama";
  return "Real AI · compatible API";
}

function responseProviderLabel(provider: string): string {
  if (provider === "deterministic-mock") return "Mock response";
  if (provider === "ollama") return "Ollama AI";
  return "AI response";
}
