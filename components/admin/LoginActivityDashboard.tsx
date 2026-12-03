"use client";

import { useCallback, useEffect, useState } from "react";
import { Activity, Clock3, Monitor, RefreshCw, Users } from "lucide-react";

type User = { id: number; name: string; email: string; is_active: boolean; is_logged_in: boolean };
type Login = { id: number; access_user_id: number; user_name: string; ip_address: string | null; browser: string | null; device: string | null; login_time: string; logout_time: string | null; logout_reason: "manual" | "automatic" | null };

const dateTime = (value: string | null) => value ? new Date(value).toLocaleString("en-GB", {
  day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: true, timeZone: "Asia/Dhaka",
}) : "Active";

export default function LoginActivityDashboard({ token }: { token: string }) {
  const [users, setUsers] = useState<User[]>([]);
  const [activities, setActivities] = useState<Login[]>([]);
  const [summary, setSummary] = useState({ totalUsers: 0, activeUsers: 0 });
  const [selected, setSelected] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async (userId?: number) => {
    setLoading(true); setError("");
    try {
      const res = await fetch(`/api/admin/login-activity${userId ? `?accessUserId=${userId}` : ""}`, {
        headers: { Authorization: `Bearer ${token}` }, cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not load login activity.");
      setUsers(data.users || []); setActivities(data.activities || []); setSummary(data.summary || { totalUsers: 0, activeUsers: 0 });
    } catch (e) { setError(e instanceof Error ? e.message : "Could not load login activity."); }
    finally { setLoading(false); }
  }, [token]);

  useEffect(() => { load(selected?.id); }, [load, selected?.id]);

  return <section className="overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm">
    <div className="h-1.5 bg-gradient-to-r from-[#00629b] to-cyan-400" />
    <div className="p-5 sm:p-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div><h2 className="text-xl font-black text-[#092c45]">User Login Activity</h2><p className="mt-1 text-sm text-slate-500">Custom access-user login history and active sessions.</p></div>
        <button onClick={() => load(selected?.id)} disabled={loading} className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-50"><RefreshCw size={14} className={loading ? "animate-spin" : ""} />Refresh</button>
      </div>
      <div className="mb-6 grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl bg-blue-50 p-4"><div className="flex items-center gap-2 text-xs font-bold text-[#00629b]"><Users size={16} />Total Users</div><p className="mt-2 text-3xl font-black text-[#092c45]">{summary.totalUsers}</p></div>
        <div className="rounded-xl bg-emerald-50 p-4"><div className="flex items-center gap-2 text-xs font-bold text-emerald-700"><Activity size={16} />Currently Active</div><p className="mt-2 text-3xl font-black text-emerald-800">{summary.activeUsers}</p></div>
      </div>
      {error && <div className="mb-4 rounded-xl bg-rose-50 p-4 text-sm text-rose-600">{error}</div>}
      <div className="overflow-hidden rounded-xl border border-slate-100">
        <div className="border-b border-slate-100 bg-slate-50 px-4 py-3 text-xs font-bold uppercase tracking-wider text-slate-500">Users</div>
        {users.map((user) => <div key={user.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-4 py-3 last:border-0">
          <div><p className="font-bold text-[#153247]">{user.name}</p><p className="text-xs text-slate-400">{user.email}</p></div>
          <div className="flex items-center gap-3"><span className={`rounded-full px-2.5 py-1 text-xs font-bold ${user.is_logged_in ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>{user.is_logged_in ? "Active" : "Offline"}</span><button onClick={() => setSelected(selected?.id === user.id ? null : user)} className="rounded-lg bg-[#00629b] px-3 py-2 text-xs font-bold text-white hover:bg-[#004f7d]">{selected?.id === user.id ? "Hide Details" : "View More"}</button></div>
        </div>)}
        {!loading && users.length === 0 && <p className="p-8 text-center text-sm text-slate-500">No access users found.</p>}
      </div>
      {selected && <div className="mt-6 overflow-hidden rounded-xl border border-slate-100">
        <div className="flex items-center justify-between bg-slate-50 px-4 py-3"><div><p className="font-bold text-[#153247]">{selected.name}</p><p className="text-xs text-slate-500">Login records</p></div><Clock3 size={17} className="text-[#00629b]" /></div>
        <div className="overflow-x-auto"><table className="w-full min-w-[850px] text-left text-sm"><thead className="border-y border-slate-100 text-xs uppercase tracking-wider text-slate-500"><tr><th className="px-4 py-3">IP</th><th className="px-4 py-3">Browser</th><th className="px-4 py-3">Device</th><th className="px-4 py-3">Login Time</th><th className="px-4 py-3">Logout Time</th></tr></thead><tbody className="divide-y divide-slate-100">{activities.map((item) => <tr key={item.id}><td className="px-4 py-3 font-mono text-xs">{item.ip_address || "Unknown"}</td><td className="px-4 py-3">{item.browser || "Unknown"}</td><td className="px-4 py-3"><span className="flex items-center gap-2"><Monitor size={14} className="text-slate-400" />{item.device || "Unknown"}</span></td><td className="whitespace-nowrap px-4 py-3 text-xs">{dateTime(item.login_time)}</td><td className="whitespace-nowrap px-4 py-3 text-xs">{dateTime(item.logout_time)}{item.logout_reason && <span className="ml-2 text-[10px] capitalize text-slate-400">({item.logout_reason})</span>}</td></tr>)}{!loading && activities.length === 0 && <tr><td colSpan={5} className="px-4 py-8 text-center text-sm text-slate-500">No login activity for this user.</td></tr>}</tbody></table></div>
      </div>}
    </div>
  </section>;
}
