import React from "react";
import { Cloud, CloudOff, RefreshCw, AlertCircle } from "lucide-react";
import { useSync } from "../sync/SyncContext";

export const SyncStatusChip: React.FC<{ onClick: () => void }> = ({ onClick }) => {
  const { status, pendingCount } = useSync();
  const view = {
    syncing: { icon: <RefreshCw className="w-4 h-4 animate-spin" />, label: "Syncing", cls: "text-indigo-600" },
    offline: { icon: <CloudOff className="w-4 h-4" />, label: "Offline", cls: "text-slate-500" },
    error: { icon: <AlertCircle className="w-4 h-4" />, label: "Sync error", cls: "text-amber-600" },
    "no-server": { icon: <CloudOff className="w-4 h-4" />, label: "No server", cls: "text-slate-400" },
    idle: { icon: <Cloud className="w-4 h-4" />, label: pendingCount ? "Pending" : "Synced", cls: "text-emerald-600" },
  }[status];
  return (
    <button
      id="btn-sync-status"
      onClick={onClick}
      title={`${view.label}${pendingCount ? ` · ${pendingCount} change(s) waiting` : ""}`}
      className={`relative p-2 rounded-xl hover:bg-slate-100 transition-colors cursor-pointer ${view.cls}`}
    >
      {view.icon}
      {pendingCount > 0 && (
        <span className="absolute -top-0.5 -right-0.5 min-w-4 h-4 px-1 rounded-full bg-amber-500 text-white text-[9px] font-bold flex items-center justify-center">
          {pendingCount > 99 ? "99+" : pendingCount}
        </span>
      )}
    </button>
  );
};
