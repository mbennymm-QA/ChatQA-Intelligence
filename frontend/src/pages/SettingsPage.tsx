import { useEffect, useState } from "react";
import { ArrowLeft, Check, KeyRound, Moon, Palette, Save, UserRound } from "lucide-react";
import { Link } from "react-router-dom";
import { Toast } from "../components/Toast";
import type { ToastMessage } from "../components/Toast";
import { useAuth } from "../contexts/AuthContext";
import { useTheme } from "../contexts/ThemeContext";
import { errorMessage, profileApi } from "../services/api";

export function SettingsPage() {
  const { user, refreshUser } = useAuth();
  const { theme, setTheme } = useTheme();
  const [name, setName] = useState(user?.full_name || "");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  useEffect(() => setName(user?.full_name || ""), [user?.full_name]);

  const saveProfile = async (event: React.FormEvent) => {
    event.preventDefault();
    setSavingProfile(true);
    try {
      await profileApi.updateName(name.trim());
      await refreshUser();
      setToast({ type: "success", text: "Profile updated." });
    } catch (error) {
      setToast({ type: "error", text: errorMessage(error) });
    } finally {
      setSavingProfile(false);
    }
  };

  const savePassword = async (event: React.FormEvent) => {
    event.preventDefault();
    setSavingPassword(true);
    try {
      await profileApi.changePassword(currentPassword, newPassword);
      setCurrentPassword("");
      setNewPassword("");
      setToast({ type: "success", text: "Password changed successfully." });
    } catch (error) {
      setToast({ type: "error", text: errorMessage(error) });
    } finally {
      setSavingPassword(false);
    }
  };

  const changeTheme = async (value: "light" | "dark" | "system") => {
    try {
      await setTheme(value);
    } catch (error) {
      setToast({ type: "error", text: errorMessage(error) });
    }
  };

  return (
    <div className="min-h-screen bg-[#f7f8fb] px-4 py-8 dark:bg-slate-950 sm:px-8">
      <div className="mx-auto max-w-3xl">
        <Link to="/" className="mb-8 inline-flex items-center gap-2 text-sm font-medium text-slate-500 hover:text-slate-900 dark:hover:text-white"><ArrowLeft size={16} /> Back to workspace</Link>
        <div className="mb-8">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-brand-600">Preferences</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-900 dark:text-white">Settings</h1>
          <p className="mt-2 text-sm text-slate-500">Manage your profile, security, and workspace appearance.</p>
        </div>

        <section className="mb-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-5 flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-blue-50 text-brand-600 dark:bg-blue-950"><UserRound size={19} /></div>
            <div><h2 className="font-semibold text-slate-900 dark:text-white">Profile information</h2><p className="text-xs text-slate-500">{user?.email}</p></div>
          </div>
          <form onSubmit={(event) => void saveProfile(event)} className="flex flex-col gap-4 sm:flex-row sm:items-end">
            <label className="flex-1 text-sm font-medium text-slate-700 dark:text-slate-300">Full name
              <input required minLength={2} maxLength={120} value={name} onChange={(event) => setName(event.target.value)} className="form-input mt-2" />
            </label>
            <button disabled={savingProfile || name.trim() === user?.full_name} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-50"><Save size={16} /> {savingProfile ? "Saving…" : "Save profile"}</button>
          </form>
        </section>

        <section className="mb-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-5 flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-violet-50 text-violet-600 dark:bg-violet-950"><KeyRound size={19} /></div>
            <div><h2 className="font-semibold text-slate-900 dark:text-white">Password & security</h2><p className="text-xs text-slate-500">Choose a unique password with at least 8 characters.</p></div>
          </div>
          <form onSubmit={(event) => void savePassword(event)} className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-medium text-slate-700 dark:text-slate-300">Current password
              <input required type="password" autoComplete="current-password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} className="form-input mt-2" />
            </label>
            <label className="text-sm font-medium text-slate-700 dark:text-slate-300">New password
              <input required minLength={8} maxLength={128} type="password" autoComplete="new-password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} className="form-input mt-2" />
            </label>
            <div className="sm:col-span-2"><button disabled={savingPassword} className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">{savingPassword ? "Updating…" : "Update password"}</button></div>
          </form>
        </section>

        <section className="mb-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-5 flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-950"><Palette size={19} /></div>
            <div><h2 className="font-semibold text-slate-900 dark:text-white">Appearance</h2><p className="text-xs text-slate-500">Your theme preference is saved to your account.</p></div>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            {([
              ["light", "Light", "A crisp, bright workspace"],
              ["dark", "Dark", "Easy on the eyes"],
              ["system", "System", "Follow your device"],
            ] as const).map(([value, title, caption]) => (
              <button key={value} onClick={() => void changeTheme(value)} className={`rounded-xl border p-4 text-left transition ${theme === value ? "border-brand-500 bg-blue-50/60 ring-2 ring-blue-100 dark:border-blue-700 dark:bg-blue-950/30 dark:ring-blue-950" : "border-slate-200 hover:border-slate-300 dark:border-slate-700 dark:hover:border-slate-600"}`}>
                <div className="flex items-center justify-between"><span className="text-sm font-semibold text-slate-800 dark:text-slate-100">{title}</span>{theme === value ? <Check size={16} className="text-brand-600" /> : <Moon size={15} className="text-slate-400" />}</div>
                <span className="mt-1 block text-xs text-slate-500">{caption}</span>
              </button>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h2 className="font-semibold text-slate-900 dark:text-white">Account</h2>
          <p className="mt-1 text-sm text-slate-500">Account created {user ? new Date(user.created_at).toLocaleDateString() : ""}. Role: <span className="font-medium capitalize">{user?.role}</span>.</p>
        </section>
      </div>
      {toast && <Toast toast={toast} onClose={() => setToast(null)} />}
    </div>
  );
}
