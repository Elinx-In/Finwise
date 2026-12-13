import React, { useState } from "react";
import { Cloud, RefreshCw } from "lucide-react";
import { COUNTRIES } from "../data/countries";
import { useSync } from "../sync/SyncContext";

const statusText: Record<string, string> = {
  idle: "Up to date",
  syncing: "Syncing…",
  offline: "Offline – changes are saved on this phone",
  error: "Last sync failed",
  "no-server": "No server address set",
};

export const AccountSyncCard: React.FC = () => {
  const { profile, status, pendingCount, lastSyncedAt, lastError, serverUrl, syncNow, changeServerUrl } = useSync();
  const [urlInput, setUrlInput] = useState(serverUrl);
  const [urlMessage, setUrlMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  if (!profile) return null;

  const saveUrl = async () => {
    setSaving(true);
    setUrlMessage(null);
    try {
      await changeServerUrl(urlInput);
      setUrlMessage({ ok: true, text: "Connected" });
    } catch (e) {
      setUrlMessage({ ok: false, text: e instanceof Error ? e.message : String(e) });
    } finally {
      setSaving(false);
    }
  };

  const country = COUNTRIES.find((c) => c.code === profile.countryCode)?.name || profile.countryCode;
  return (
    <div id="account-sync-card" className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4 text-xs">
      <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2 border-b border-slate-100 pb-2">
        <Cloud className="w-4 h-4 text-indigo-600" />
        <span>Account & Sync</span>
      </h3>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <div className="text-[11px] font-bold text-slate-500 uppercase">Email</div>
          <div className="font-semibold text-slate-900 break-all">{profile.email}</div>
        </div>
        <div>
          <div className="text-[11px] font-bold text-slate-500 uppercase">Country</div>
          <div className="font-semibold text-slate-900">{country}</div>
        </div>
        <div>
          <div className="text-[11px] font-bold text-slate-500 uppercase">Status</div>
          <div className="font-semibold text-slate-900">
            {statusText[status]}
            {pendingCount > 0 && ` · ${pendingCount} waiting`}
          </div>
          {lastSyncedAt && <div className="text-slate-500">Last sync {new Date(lastSyncedAt).toLocaleString()}</div>}
        </div>
      </div>
      {lastError && <p className="text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 break-words">{lastError}</p>}
      <div>
        <label htmlFor="server-url" className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
          Server address
        </label>
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            id="server-url"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            placeholder="https://xxxx.ngrok-free.app"
            autoCapitalize="none"
            autoCorrect="off"
            className="flex-1 px-3 py-2.5 rounded-xl border border-slate-200 text-slate-900 font-semibold text-xs focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
          />
          <button
            onClick={() => void saveUrl()}
            disabled={saving}
            className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold cursor-pointer disabled:opacity-60"
          >
            {saving ? "Checking…" : "Save & test"}
          </button>
          <button
            onClick={() => void syncNow()}
            className="flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${status === "syncing" ? "animate-spin" : ""}`} /> Sync now
          </button>
        </div>
        {urlMessage && (
          <p className={`mt-1 font-semibold ${urlMessage.ok ? "text-emerald-700" : "text-red-600"}`}>{urlMessage.text}</p>
        )}
      </div>
    </div>
  );
};
