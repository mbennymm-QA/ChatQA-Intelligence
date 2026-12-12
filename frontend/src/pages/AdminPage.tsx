import { useEffect, useState } from "react";
import {
  Activity,
  ArrowLeft,
  ArrowUpRight,
  Bot,
  ChevronDown,
  ChevronRight,
  CircleUserRound,
  LayoutDashboard,
  MessageSquareText,
  Shield,
  Users,
} from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { Toast } from "../components/Toast";
import type { ToastMessage } from "../components/Toast";
import { useAuth } from "../contexts/AuthContext";
import { adminApi, errorMessage } from "../services/api";
import type { AdminConversation, Dashboard, User } from "../types";
import { formatDate, initials } from "../utils/format";

export function AdminPage({ section = "overview" }: { section?: "overview" | "users" | "conversations" }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [conversations, setConversations] = useState<AdminConversation[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const request = async () => {
      try {
        if (section === "overview") {
          const [stats, userList] = await Promise.all([adminApi.dashboard(), adminApi.users()]);
          if (active) {
            setDashboard(stats);
            setUsers(userList.items);
          }
        } else if (section === "users") {
          const result = await adminApi.users();
          if (active) setUsers(result.items);
        } else {
          const result = await adminApi.conversations();
          if (active) setConversations(result.items);
        }
      } catch (error) {
        if (active) setToast({ type: "error", text: errorMessage(error) });
      } finally {
        if (active) setLoading(false);
      }
    };
    void request();
    return () => {
      active = false;
    };
  }, [section]);

  const toggleUser = async (target: User) => {
    try {
      const updated = await adminApi.setUserStatus(target.id, !target.is_active);
      setUsers((current) => current.map((item) => item.id === updated.id ? updated : item));
      setToast({ type: "success", text: `${target.full_name} is now ${updated.is_active ? "active" : "disabled"}.` });
    } catch (error) {
      setToast({ type: "error", text: errorMessage(error) });
    }
  };

  const signOut = () => {
    logout();
    navigate("/login");
  };

  return (
    <div className="flex min-h-screen bg-[#f7f8fb] dark:bg-slate-950">
      <aside className="hidden w-[250px] shrink-0 border-r border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-950 md:flex md:flex-col">
        <Link to="/" className="mb-10 flex items-center gap-3">
          <div className="grid h-9 w-9 place-items-center rounded-xl bg-brand-600 text-white"><Bot size={19} /></div>
          <div><div className="text-sm font-bold text-slate-900 dark:text-white">ChatQA</div><div className="text-[11px] text-slate-500">Admin console</div></div>
        </Link>
        <p className="mb-3 px-2 text-[10px] font-bold uppercase tracking-[0.15em] text-slate-400">Administration</p>
        <nav className="space-y-1">
          <AdminNavLink to="/admin" active={section === "overview"} icon={<LayoutDashboard size={17} />}>Overview</AdminNavLink>
          <AdminNavLink to="/admin/users" active={section === "users"} icon={<Users size={17} />}>Users</AdminNavLink>
          <AdminNavLink to="/admin/conversations" active={section === "conversations"} icon={<MessageSquareText size={17} />}>Conversations</AdminNavLink>
        </nav>
        <div className="mt-auto">
          <Link to="/" className="sidebar-link"><ArrowLeft size={17} /> Back to workspace</Link>
          <button onClick={signOut} className="sidebar-link mt-1 w-full">Sign out</button>
        </div>
      </aside>

      <main className="min-w-0 flex-1">
        <header className="flex h-[72px] items-center justify-between border-b border-slate-200 bg-white px-5 sm:px-8 dark:border-slate-800 dark:bg-slate-950">
          <div className="flex items-center gap-2 text-sm">
            <span className="font-medium text-slate-400">Admin</span><ChevronRight size={14} className="text-slate-300" /><span className="font-semibold capitalize text-slate-800 dark:text-slate-100">{section}</span>
          </div>
          <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
            <div className="grid h-8 w-8 place-items-center rounded-full bg-violet-100 text-[10px] font-bold text-violet-700 dark:bg-violet-950 dark:text-violet-200">{initials(user?.full_name || "Admin")}</div>
            <span className="hidden sm:inline">{user?.full_name}</span>
          </div>
        </header>
        <div className="mx-auto max-w-7xl px-5 py-8 sm:px-8">
          <div className="mb-6 flex items-end justify-between">
            <div><p className="text-xs font-semibold uppercase tracking-[0.15em] text-brand-600">Management</p><h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-900 dark:text-white">{section === "overview" ? "Overview" : section === "users" ? "User management" : "Conversations"}</h1><p className="mt-1 text-sm text-slate-500">Monitor activity and manage the ChatQA workspace.</p></div>
            <Shield size={22} className="mb-1 hidden text-slate-300 sm:block" />
          </div>

          <div className="mb-5 flex gap-2 overflow-auto md:hidden">
            <AdminNavLink to="/admin" active={section === "overview"} icon={<LayoutDashboard size={15} />}>Overview</AdminNavLink>
            <AdminNavLink to="/admin/users" active={section === "users"} icon={<Users size={15} />}>Users</AdminNavLink>
            <AdminNavLink to="/admin/conversations" active={section === "conversations"} icon={<MessageSquareText size={15} />}>Chats</AdminNavLink>
          </div>

          {loading ? <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">Loading administration data…</div> : (
            <>
              {(section === "overview" || section === "users") && section === "overview" && dashboard && (
                <>
                  <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                    <StatCard label="Registered users" value={dashboard.total_users} icon={<Users size={18} />} tone="blue" />
                    <StatCard label="Conversations" value={dashboard.total_conversations} icon={<MessageSquareText size={18} />} tone="violet" />
                    <StatCard label="Total messages" value={dashboard.total_messages} icon={<Activity size={18} />} tone="amber" />
                  </div>
                  <div className="grid gap-5 xl:grid-cols-[1.3fr_0.7fr]">
                    <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                      <div className="mb-4 flex items-center justify-between"><div><h2 className="font-semibold text-slate-900 dark:text-white">Recent activity</h2><p className="mt-1 text-xs text-slate-500">Latest user messages across the workspace</p></div><Activity size={17} className="text-slate-400" /></div>
                      {dashboard.recent_activity.length === 0 ? <EmptyState text="No chat activity yet." /> : (
                        <div className="divide-y divide-slate-100 dark:divide-slate-800">
                          {dashboard.recent_activity.map((activity) => (
                            <div key={activity.id} className="flex gap-3 py-3.5">
                              <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-blue-50 text-brand-600 dark:bg-blue-950"><CircleUserRound size={16} /></div>
                              <div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-1 text-xs"><span className="font-semibold text-slate-800 dark:text-slate-200">{activity.user_name}</span><span className="text-slate-400">in</span><span className="font-medium text-slate-600 dark:text-slate-300">{activity.conversation_title}</span></div><p className="mt-1 truncate text-xs text-slate-500">{activity.content}</p></div>
                              <time className="shrink-0 text-[10px] text-slate-400">{formatDate(activity.created_at)}</time>
                            </div>
                          ))}
                        </div>
                      )}
                    </section>
                    <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                      <div className="mb-4 flex items-center justify-between"><div><h2 className="font-semibold text-slate-900 dark:text-white">Recent users</h2><p className="mt-1 text-xs text-slate-500">Latest registered accounts</p></div><Link to="/admin/users" aria-label="View all users" className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"><ArrowUpRight size={16} /></Link></div>
                      <div className="space-y-3">
                        {users.slice(0, 5).map((item) => <UserCompact key={item.id} user={item} />)}
                        {users.length === 0 && <EmptyState text="No users found." />}
                      </div>
                    </section>
                  </div>
                </>
              )}
              {section === "users" && <UsersTable users={users} onToggle={(item) => void toggleUser(item)} />}
              {section === "conversations" && <ConversationTable conversations={conversations} />}
            </>
          )}
        </div>
      </main>
      {toast && <Toast toast={toast} onClose={() => setToast(null)} />}
    </div>
  );
}

function AdminNavLink({ to, active, icon, children }: { to: string; active: boolean; icon: React.ReactNode; children: React.ReactNode }) {
  return <Link to={to} className={`flex shrink-0 items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${active ? "bg-blue-50 text-brand-700 dark:bg-blue-950/50 dark:text-blue-300" : "text-slate-500 hover:bg-slate-50 hover:text-slate-800 dark:hover:bg-slate-900 dark:hover:text-slate-200"}`}>{icon}{children}</Link>;
}

function StatCard({ label, value, icon, tone }: { label: string; value: number; icon: React.ReactNode; tone: "blue" | "violet" | "amber" }) {
  const tones = { blue: "bg-blue-50 text-blue-600 dark:bg-blue-950 dark:text-blue-300", violet: "bg-violet-50 text-violet-600 dark:bg-violet-950 dark:text-violet-300", amber: "bg-amber-50 text-amber-600 dark:bg-amber-950 dark:text-amber-300" };
  return <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"><div className="flex items-center justify-between"><span className="text-xs font-medium text-slate-500">{label}</span><span className={`grid h-9 w-9 place-items-center rounded-xl ${tones[tone]}`}>{icon}</span></div><div className="mt-4 text-3xl font-semibold tracking-tight text-slate-900 dark:text-white">{value.toLocaleString()}</div><div className="mt-2 text-[11px] text-slate-400">All time</div></div>;
}

function UserCompact({ user }: { user: User }) {
  return <div className="flex items-center gap-3"><div className="grid h-8 w-8 place-items-center rounded-full bg-slate-100 text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">{initials(user.full_name)}</div><div className="min-w-0 flex-1"><div className="truncate text-xs font-semibold text-slate-800 dark:text-slate-200">{user.full_name}</div><div className="truncate text-[10px] text-slate-400">{user.email}</div></div><span className={`h-2 w-2 rounded-full ${user.is_active ? "bg-emerald-500" : "bg-slate-300"}`} /></div>;
}

function UsersTable({ users, onToggle }: { users: User[]; onToggle: (user: User) => void }) {
  return <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
    <div className="border-b border-slate-100 p-5 dark:border-slate-800"><h2 className="font-semibold text-slate-900 dark:text-white">All users</h2><p className="mt-1 text-xs text-slate-500">{users.length} accounts on this page</p></div>
    <div className="overflow-x-auto"><table className="w-full min-w-[700px] text-left text-sm"><thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-400 dark:bg-slate-950"><tr><th className="px-5 py-3 font-semibold">User</th><th className="px-5 py-3 font-semibold">Role</th><th className="px-5 py-3 font-semibold">Joined</th><th className="px-5 py-3 font-semibold">Status</th><th className="px-5 py-3 text-right font-semibold">Action</th></tr></thead><tbody className="divide-y divide-slate-100 dark:divide-slate-800">
      {users.map((item) => <tr key={item.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-950/50"><td className="px-5 py-4"><div className="flex items-center gap-3"><div className="grid h-9 w-9 place-items-center rounded-full bg-blue-50 text-xs font-semibold text-brand-700 dark:bg-blue-950 dark:text-blue-300">{initials(item.full_name)}</div><div><div className="font-medium text-slate-800 dark:text-slate-200">{item.full_name}</div><div className="text-xs text-slate-400">{item.email}</div></div></div></td><td className="px-5 py-4 capitalize text-slate-600 dark:text-slate-300">{item.role}</td><td className="px-5 py-4 text-xs text-slate-500">{new Date(item.created_at).toLocaleDateString()}</td><td className="px-5 py-4"><span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${item.is_active ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300" : "bg-slate-100 text-slate-500 dark:bg-slate-800"}`}>{item.is_active ? "Active" : "Disabled"}</span></td><td className="px-5 py-4 text-right"><button onClick={() => onToggle(item)} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">{item.is_active ? "Disable" : "Enable"}<ChevronDown size={12} className="ml-1 inline" /></button></td></tr>)}
      {users.length === 0 && <tr><td colSpan={5} className="py-12"><EmptyState text="No users registered yet." /></td></tr>}
    </tbody></table></div>
  </section>;
}

function ConversationTable({ conversations }: { conversations: AdminConversation[] }) {
  return <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
    <div className="border-b border-slate-100 p-5 dark:border-slate-800"><h2 className="font-semibold text-slate-900 dark:text-white">All conversations</h2><p className="mt-1 text-xs text-slate-500">{conversations.length} conversations on this page</p></div>
    <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm"><thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-400 dark:bg-slate-950"><tr><th className="px-5 py-3 font-semibold">Conversation</th><th className="px-5 py-3 font-semibold">Owner</th><th className="px-5 py-3 font-semibold">Messages</th><th className="px-5 py-3 font-semibold">Created</th><th className="px-5 py-3 font-semibold">Last activity</th></tr></thead><tbody className="divide-y divide-slate-100 dark:divide-slate-800">{conversations.map((item) => <tr key={item.id}><td className="px-5 py-4 font-medium text-slate-800 dark:text-slate-200">{item.title}</td><td className="px-5 py-4"><div className="font-medium text-slate-700 dark:text-slate-300">{item.owner_name}</div><div className="text-[11px] text-slate-400">{item.owner_email}</div></td><td className="px-5 py-4 text-slate-500">{item.message_count}</td><td className="px-5 py-4 text-xs text-slate-500">{formatDate(item.created_at)}</td><td className="px-5 py-4 text-xs text-slate-500">{formatDate(item.updated_at)}</td></tr>)}{conversations.length === 0 && <tr><td colSpan={5} className="py-12"><EmptyState text="No conversations yet." /></td></tr>}</tbody></table></div>
  </section>;
}

function EmptyState({ text }: { text: string }) {
  return <div className="py-4 text-center text-xs text-slate-400">{text}</div>;
}
