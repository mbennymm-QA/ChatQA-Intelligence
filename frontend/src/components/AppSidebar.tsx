import { useEffect, useState } from "react";
import {
  Bot,
  ChevronDown,
  ChevronsLeft,
  Clock3,
  LogOut,
  MessageSquarePlus,
  MoreHorizontal,
  Search,
  Settings,
  Shield,
  Trash2,
  UserRound,
} from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import type { Conversation } from "../types";
import { initials } from "../utils/format";
import { useAuth } from "../contexts/AuthContext";

interface AppSidebarProps {
  conversations: Conversation[];
  activeId: number | null;
  search: string;
  onSearch: (value: string) => void;
  onSelect: (id: number) => void;
  onNew: () => void;
  onRename: (conversation: Conversation) => void;
  onDelete: (conversation: Conversation) => void;
  onCloseMobile: () => void;
}

export function AppSidebar({
  conversations,
  activeId,
  search,
  onSearch,
  onSelect,
  onNew,
  onRename,
  onDelete,
  onCloseMobile,
}: AppSidebarProps) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [menuId, setMenuId] = useState<number | null>(null);

  useEffect(() => {
    const close = () => setMenuId(null);
    window.addEventListener("click", close);
    return () => window.removeEventListener("click", close);
  }, []);

  const signOut = () => {
    logout();
    navigate("/login");
  };

  return (
    <aside className="flex h-full w-[280px] shrink-0 flex-col border-r border-slate-200/80 bg-[#f7f8fb] dark:border-slate-800 dark:bg-slate-950">
      <div className="flex h-[72px] items-center justify-between px-5">
        <Link to="/" onClick={onCloseMobile} className="flex items-center gap-3">
          <div className="grid h-9 w-9 place-items-center rounded-xl bg-brand-600 text-white shadow-sm">
            <Bot size={20} />
          </div>
          <div>
            <div className="text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">ChatQA</div>
            <div className="text-[11px] font-medium text-slate-500">Intelligence</div>
          </div>
        </Link>
        <button onClick={onCloseMobile} aria-label="Close navigation" className="rounded-lg p-2 text-slate-400 hover:bg-white md:hidden dark:hover:bg-slate-800">
          <ChevronsLeft size={18} />
        </button>
      </div>

      <div className="px-4 pb-4">
        <button
          onClick={onNew}
          className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-700 focus:outline-none focus:ring-4 focus:ring-brand-100"
        >
          <MessageSquarePlus size={17} /> New conversation
        </button>
      </div>

      <div className="px-4 pb-3">
        <div className="relative">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(event) => onSearch(event.target.value)}
            placeholder="Search conversations"
            aria-label="Search conversations"
            className="h-10 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-xs outline-none transition placeholder:text-slate-400 focus:border-brand-500 focus:ring-2 focus:ring-brand-100 dark:border-slate-700 dark:bg-slate-900 dark:focus:ring-brand-900"
          />
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-3">
        <div className="flex items-center gap-2 px-2 py-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">
          <Clock3 size={13} /> Recent
        </div>
        {conversations.length === 0 ? (
          <p className="px-2 py-4 text-xs leading-5 text-slate-400">
            {search ? "No conversations match that search." : "Your conversation history will appear here."}
          </p>
        ) : (
          <div className="space-y-1">
            {conversations.map((conversation) => (
              <div key={conversation.id} className="group relative">
                <button
                  onClick={() => {
                    onSelect(conversation.id);
                    onCloseMobile();
                  }}
                  className={`flex w-full items-center gap-2 rounded-lg py-2.5 pl-3 pr-9 text-left text-[13px] transition ${
                    activeId === conversation.id
                      ? "bg-white font-medium text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white"
                      : "text-slate-600 hover:bg-white/75 dark:text-slate-400 dark:hover:bg-slate-900"
                  }`}
                >
                  <span className="truncate">{conversation.title}</span>
                </button>
                <button
                  aria-label={`Conversation options for ${conversation.title}`}
                  onClick={(event) => {
                    event.stopPropagation();
                    setMenuId(menuId === conversation.id ? null : conversation.id);
                  }}
                  className={`absolute right-1.5 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700 ${
                    activeId === conversation.id ? "opacity-100" : "opacity-0 group-hover:opacity-100 focus:opacity-100"
                  }`}
                >
                  <MoreHorizontal size={16} />
                </button>
                {menuId === conversation.id && (
                  <div
                    onClick={(event) => event.stopPropagation()}
                    className="absolute right-0 top-9 z-20 w-40 rounded-xl border border-slate-200 bg-white p-1.5 shadow-soft dark:border-slate-700 dark:bg-slate-900"
                  >
                    <button onClick={() => { setMenuId(null); onRename(conversation); }} className="menu-item">
                      <Settings size={14} /> Rename
                    </button>
                    <button onClick={() => { setMenuId(null); onDelete(conversation); }} className="menu-item text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/30">
                      <Trash2 size={14} /> Delete
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="border-t border-slate-200/80 p-3 dark:border-slate-800">
        {user?.role === "admin" && (
          <Link to="/admin" onClick={onCloseMobile} className="sidebar-link mb-1">
            <Shield size={17} /> Admin console
          </Link>
        )}
        <Link to="/settings" onClick={onCloseMobile} className="sidebar-link mb-1">
          <Settings size={17} /> Settings
        </Link>
        <button onClick={signOut} className="sidebar-link w-full">
          <LogOut size={17} /> Sign out
        </button>
        <div className="mt-3 flex items-center gap-3 rounded-xl bg-white px-3 py-2.5 dark:bg-slate-900">
          <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-blue-100 text-xs font-semibold text-brand-700 dark:bg-blue-950 dark:text-blue-300">
            {user ? initials(user.full_name) : <UserRound size={15} />}
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-xs font-semibold text-slate-800 dark:text-slate-100">{user?.full_name}</div>
            <div className="truncate text-[10px] text-slate-500">{user?.email}</div>
          </div>
          <ChevronDown size={14} className="text-slate-400" />
        </div>
      </div>
    </aside>
  );
}
