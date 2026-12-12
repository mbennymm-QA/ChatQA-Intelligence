import { AlertCircle, CheckCircle2, X } from "lucide-react";

export interface ToastMessage {
  type: "success" | "error";
  text: string;
}

export function Toast({ toast, onClose }: { toast: ToastMessage; onClose: () => void }) {
  const success = toast.type === "success";
  return (
    <div
      role="status"
      className={`fixed right-4 top-4 z-50 flex max-w-sm items-center gap-3 rounded-xl border bg-white px-4 py-3 shadow-soft dark:border-slate-700 dark:bg-slate-900 ${
        success ? "border-emerald-200 text-emerald-800 dark:text-emerald-300" : "border-rose-200 text-rose-800 dark:text-rose-300"
      }`}
    >
      {success ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
      <span className="text-sm">{toast.text}</span>
      <button onClick={onClose} aria-label="Dismiss notification" className="ml-1 rounded p-1 hover:bg-slate-100 dark:hover:bg-slate-800">
        <X size={15} />
      </button>
    </div>
  );
}
