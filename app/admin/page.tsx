"use client";

import { useCallback, useEffect, useState } from "react";
import Header from "@/components/Header";
import AccessUsersManager from "@/components/admin/AccessUsersManager";
import LoginActivityDashboard from "@/components/admin/LoginActivityDashboard";
import { getBrowserSupabase } from "@/lib/supabase";
import { DAYS, type Day, type StudentRow } from "@/lib/types";
import {
  calculateFreeSlots,
  formatDuration,
  formatTime,
  totalClassMinutes,
} from "@/lib/time";
import {
  Search,
  LogIn,
  LogOut,
  Users,
  Clock3,
  BookOpen,
  ArrowLeft,
  UserRound,
  GraduationCap,
  Crown,
  CalendarDays,
  ArrowUpRight,
  ShieldCheck,
  Menu,
  X,
  Activity,
  Monitor,
  ChevronRight,
  RefreshCw,
  LogIn as LoginIcon,
} from "lucide-react";

type ActivityRow = {
  activity_id: number;
  activity_type: "CREATE" | "UPDATE";
  ip_address: string | null;
  browser: string | null;
  device: string | null;
  activity_details: Record<string, unknown> | null;
  success: boolean;
  created_at: string;
};

type AccessUser = {
  id: number;
  name: string;
  email: string;
  allowed_roles: string[];
  can_view_schedules: boolean;
  can_view_activity: boolean;
};

// ============================================================
// SUMMARY CARDS COMPONENT
// Change the card layout, colors, labels, or spacing here only.
// Dashboard data is passed through the counts prop.
// ============================================================
type SummaryCounts = {
  total: number;
  volunteer: number;
  lead: number;
  executive: number;
};

function SummaryCards({ counts }: { counts: SummaryCounts }) {
  // Add or edit summary cards here: icon, title, description, and count.
  const cards = [
    {
      title: "Total Members",
      count: counts.total,
      icon: Users,
    },
    {
      title: "Volunteers",
      count: counts.volunteer,
      icon: UserRound,
    },
    {
      title: "Lead Volunteers",
      count: counts.lead,
      icon: Crown,
    },
    {
      title: "Executives",
      count: counts.executive,
      icon: ShieldCheck,
    },
  ];

  return (
  // COMPACT SUMMARY CARDS DESIGN
  <div className="mx-auto mb-5 grid w-full grid-cols-2 gap-3  sm:grid-cols-4 md:max-w-2xl xl:max-w-5xl xl:grid-cols-4">

    {cards.map((item) => {
      const Icon = item.icon;

      return (
        <div
          key={item.title}
          className="overflow-hidden rounded-xl border border-slate-200/80 bg-white shadow-sm transition-shadow hover:shadow-md"
        >
          {/* Top Gradient Line */}
          <div className="h-1 w-full bg-gradient-to-r from-violet-500 to-teal-400" />

          <div className="p-3.5">
            {/* Icon and Count */}
            <div className="mb-3 flex items-center justify-between">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                <Icon size={19} strokeWidth={1.8} />
              </div>

              <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-bold tabular-nums text-blue-600">
                {item.count}
              </span>
            </div>

            {/* Title */}
            <h3 className="text-base font-bold text-slate-900">
              {item.title}
            </h3>

          </div>
        </div>
      );
    })}
  </div>
);
}

// ============================================================
// ADMIN PAGE
// Keep API/authentication/state logic in this component.
// UI sections are separated with clear comments below.
// ============================================================
export default function AdminPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [session, setSession] = useState<string | null>(null);
  const [accessUser, setAccessUser] = useState<AccessUser | null>(null);

  const [students, setStudents] = useState<StudentRow[]>([]);
  const [counts, setCounts] = useState({
    total: 0,
    volunteer: 0,
    lead: 0,
    executive: 0,
  });

  const [search, setSearch] = useState("");
  const [role, setRole] = useState("all");
  const [selected, setSelected] = useState<StudentRow | null>(null);
  const [day, setDay] = useState<Day>("Saturday");

  const [activeTab, setActiveTab] = useState<
    "schedules" | "activity" | "access-users" | "login-activity"
  >("schedules");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [activityMember, setActivityMember] =
    useState<StudentRow | null>(null);
  const [activities, setActivities] = useState<ActivityRow[]>([]);
  const [activityLoading, setActivityLoading] = useState(false);
  const [activityError, setActivityError] = useState("");

  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  // Restore either the regular Supabase Admin session or the custom Access User session.
  useEffect(() => {
    let mounted = true;
    const client = getBrowserSupabase();

    async function restoreSession() {
      try {
        const { data } = await client.auth.getSession();

        if (!mounted) return;

        if (data.session?.access_token) {
          setSession(data.session.access_token);
          setAccessUser(null);
          return;
        }

        // Access User session is stored in an HttpOnly cookie.
        const res = await fetch("/api/admin/access-session", {
          method: "GET",
          cache: "no-store",
        });
        const result = await res.json();

        if (mounted && res.ok && result.user) {
          setAccessUser(result.user);
          setSession("access-user");
        }
      } catch (e) {
        if (mounted) {
          setError(
            e instanceof Error ? e.message : "Could not restore login session."
          );
        }
      }
    }

    restoreSession();

    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((_event, currentSession) => {
      // Do not overwrite an active custom Access User session.
      if (!mounted) return;
      if (currentSession?.access_token) {
        setAccessUser(null);
        setSession(currentSession.access_token);
      } else {
        setSession((current) => current === "access-user" ? current : null);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  // This does not extend the session. It only clears the dashboard UI after
  // the server-enforced two-hour cookie lifetime; APIs still verify expiry.
  useEffect(() => {
    if (session !== "access-user") return;
    const timeout = window.setTimeout(async () => {
      await fetch("/api/admin/access-session", { cache: "no-store" });
      setSession(null);
      setAccessUser(null);
    }, 2 * 60 * 60 * 1000);
    return () => window.clearTimeout(timeout);
  }, [session]);

  const load = useCallback(
    async (token = session) => {
      if (!token) return;

      setLoading(true);
      setError("");

      try {
        const q = new URLSearchParams({ search, role });

        const headers: Record<string, string> = {};
        // Custom Access User requests authenticate through the HttpOnly cookie.
        if (token !== "access-user") {
          headers.Authorization = `Bearer ${token}`;
        }

        const res = await fetch(`/api/admin/students?${q}`, {
          headers,
          credentials: "same-origin",
        });

        const data = await res.json();

        if (!res.ok) {
          throw new Error(data.error || "Unable to load students.");
        }

        setStudents(data.students || []);

        setCounts(
          data.summary || {
            total: 0,
            volunteer: 0,
            lead: 0,
            executive: 0,
          }
        );

        setSelected((current) => {
          if (!current) return current;

          const updated = (data.students || []).find(
            (s: StudentRow) => s.id === current.id
          );

          return updated || null;
        });

        setActivityMember((current) => {
          if (!current) return current;

          const updated = (data.students || []).find(
            (s: StudentRow) => s.id === current.id
          );

          return updated || null;
        });
      } catch (e) {
        setError(
          e instanceof Error
            ? e.message
            : "Unable to load students."
        );
      } finally {
        setLoading(false);
      }
    },
    [session, search, role]
  );

  useEffect(() => {
    if (session) {
      load(session);
    }
  }, [session, load]);

  async function login(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      // First try the existing Supabase Admin login.
      const { data, error: adminLoginError } =
        await getBrowserSupabase().auth.signInWithPassword({
          email: email.trim(),
          password,
        });

      if (!adminLoginError && data.session?.access_token) {
        setAccessUser(null);
        setSession(data.session.access_token);
        setPassword("");
        return;
      }

      // If Supabase login fails, try the custom Access User login.
      const accessRes = await fetch("/api/admin/access-login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ email: email.trim(), password }),
      });

      const accessData = await accessRes.json();

      if (!accessRes.ok || !accessData.success || !accessData.user) {
        throw new Error(
          accessData.error ||
            adminLoginError?.message ||
            "Invalid login credentials."
        );
      }

      setAccessUser(accessData.user);
      setSession("access-user");
      setPassword("");
      setSelected(null);
      setActivityMember(null);
      setActivities([]);
      setActiveTab(accessData.user.can_view_schedules ? "schedules" : "activity");
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Unable to sign in."
      );
    } finally {
      setLoading(false);
    }
  }

  async function logout() {
    try {
      if (accessUser || session === "access-user") {
        await fetch("/api/admin/access-logout", {
          method: "POST",
          credentials: "same-origin",
        });
      } else {
        await getBrowserSupabase().auth.signOut();
      }
    } finally {
      setSession(null);
      setAccessUser(null);
      setStudents([]);
      setSelected(null);
      setActivityMember(null);
      setActivities([]);
      setActiveTab("schedules");
      setError("");
    }
  }

  async function loadActivities(student: StudentRow) {
    if (!session) return;

    setActivityMember(student);
    setActivities([]);
    setActivityError("");
    setActivityLoading(true);

    try {
      const res = await fetch(
        `/api/admin/activities?studentId=${encodeURIComponent(student.id)}`,
        {
          headers: session === "access-user"
            ? {}
            : { Authorization: `Bearer ${session}` },
          credentials: "same-origin",
        }
      );

      const data = await res.json();

      if (!res.ok) {
        throw new Error(
          data.error || "Could not load activities."
        );
      }

      setActivities(data.activities || []);
    } catch (e) {
      setActivityError(
        e instanceof Error
          ? e.message
          : "Unable to load activity history."
      );
    } finally {
      setActivityLoading(false);
    }
  }

  const classes =
    selected?.courses.flatMap((c) =>
      c.course_schedules
        .filter((s) => s.day === day)
        .map((s) => ({
          ...s,
          course_name: c.course_name,
        }))
    ) || [];

  const free = calculateFreeSlots(classes);
  const classMinutes = totalClassMinutes(classes);
  const freeMinutes = 540 - classMinutes;



  return (
    <>
      <Header />

      <main className="min-h-screen bg-[#f3f6fa] px-3 py-5 sm:px-5 sm:py-6 lg:px-8 lg:py-8">
        <div className="mx-auto max-w-7xl">

          {/* Page Header */}
          <div className="mb-6 flex items-center justify-between gap-4">
            <div>
              {/* <h1 className="text-2xl font-black text-[#092c45]">
                Admin Dashboard
              </h1> */}
              {accessUser && (
                <div className="mt-1 text-xs font-semibold text-slate-500">
                  <h1 className="text-2xl font-black text-[#092c45]">
                    <i>Welcome Back, {accessUser.name} !</i>
                  </h1>
                </div>
              )}
            </div>

            {session && (
              <button
                onClick={logout}
                className="flex shrink-0 items-center gap-2 rounded-xl border border-rose-200 bg-white px-3 py-2.5 text-sm font-bold text-rose-600 shadow-sm transition hover:bg-rose-50 sm:px-4"
              >
                <LogOut size={16} />
                <span className="hidden sm:inline">Sign Out</span>
              </button>
            )}
          </div>

          {/* Login Form */}
          {!session ? (
            <div className="flex min-h-[60vh] items-center justify-center">
              <form
                onSubmit={login}
                className="w-full max-w-md overflow-hidden rounded-3xl border border-slate-100 bg-white shadow-xl shadow-slate-200/60"
              >
                <div className="h-1.5 bg-gradient-to-r from-[#00629b] to-cyan-400" />

                <div className="p-7 sm:p-9">
                  <div className="mb-6 text-center">
                    <div className="mx-auto mb-4 grid h-16 w-16 place-items-center rounded-2xl bg-blue-50 text-[#00629b]">
                      <ShieldCheck size={30} />
                    </div>

                    <h2 className="text-2xl font-black text-[#092c45]">
                      Sign In
                    </h2>

                    <p className="mt-2 text-sm text-slate-400">
                      Sign in to access the dashboard.
                    </p>
                  </div>

                  <label className="block text-sm font-bold text-slate-700">
                    Email Address

                    <input
                      className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm outline-none transition focus:border-[#00629b] focus:bg-white focus:ring-4 focus:ring-blue-50"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                    />
                  </label>

                  <label className="mt-5 block text-sm font-bold text-slate-700">
                    Password

                    <input
                      className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm outline-none transition focus:border-[#00629b] focus:bg-white focus:ring-4 focus:ring-blue-50"
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                    />
                  </label>

                  {error && (
                    <p className="mt-4 rounded-xl bg-rose-50 p-3 text-sm text-rose-600">
                      {error}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={loading}
                    className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-[#00629b] py-3 font-bold text-white shadow-lg shadow-blue-900/10 transition hover:bg-[#004f7d]"
                  >
                    <LogIn size={17} />
                    {loading ? "Signing In..." : "Sign In"}
                  </button>
                </div>
              </form>
            </div>
          ) : (
            <>
              {/* Error Message */}
              {error && (
                <div className="mb-5 rounded-xl border border-rose-100 bg-rose-50 p-4 text-sm text-rose-700">
                  {error}
                </div>
              )}

              {/* SUMMARY CARDS: Edit the SummaryCards component below to change this section only. */}
              {!accessUser && <SummaryCards counts={counts} />}

              {/* Dashboard Layout */}
              <div className="flex flex-col gap-4 sm:gap-5 md:flex-row">

                {/* Mobile Menu Button */}
                <div className="flex items-center justify-between rounded-xl border border-slate-100 bg-white p-3 shadow-sm md:hidden">
                  <span className="font-bold text-[#092c45]">
                    Dashboard Menu
                  </span>

                  <button
                    onClick={() =>
                      setMobileMenuOpen(!mobileMenuOpen)
                    }
                    className="rounded-lg bg-blue-50 p-2 text-[#00629b]"
                    aria-label="Toggle dashboard menu"
                  >
                    {mobileMenuOpen ? (
                      <X size={21} />
                    ) : (
                      <Menu size={21} />
                    )}
                  </button>
                </div>

                {/* Sidebar */}
                <aside
                  className={`${
                    mobileMenuOpen ? "block" : "hidden"
                  } w-full shrink-0 rounded-2xl border border-slate-100 bg-white p-3 shadow-sm md:block md:w-16 lg:w-64`}
                >
                  <div className="mb-4 hidden px-3 py-3 lg:block">
                    <h3 className="font-black text-[#092c45]">
                      Dashboard Menu
                    </h3>
                  </div>

                  {(!accessUser || accessUser.can_view_schedules) && <button
                    onClick={() => {
                      setActiveTab("schedules");
                      setActivityMember(null);
                      setMobileMenuOpen(false);
                    }}
                    title="Member Course Schedules"
                    className={`flex w-full items-center gap-3 rounded-xl px-4 py-3 text-left text-sm font-bold transition md:justify-center md:px-0 lg:justify-start lg:px-4 ${
                      activeTab === "schedules"
                        ? "bg-[#00629b] text-white shadow-md"
                        : "text-slate-600 hover:bg-blue-50 hover:text-[#00629b]"
                    }`}
                  >
                    <BookOpen size={19} className="shrink-0" />
                    <span className="md:hidden lg:inline">
                      Member Course Schedules
                    </span>
                  </button>}

                  {(!accessUser || accessUser.can_view_activity) && <button
                    onClick={() => {
                      setActiveTab("activity");
                      setActivityMember(null);
                      setActivities([]);
                      setActivityError("");
                      setMobileMenuOpen(false);
                    }}
                    title="Member Activity"
                    className={`mt-2 flex w-full items-center gap-3 rounded-xl px-4 py-3 text-left text-sm font-bold transition md:justify-center md:px-0 lg:justify-start lg:px-4 ${
                      activeTab === "activity"
                        ? "bg-[#00629b] text-white shadow-md"
                        : "text-slate-600 hover:bg-blue-50 hover:text-[#00629b]"
                    }`}
                  >
                    <Activity size={19} className="shrink-0" />
                    <span className="md:hidden lg:inline">
                      Member Activity
                    </span>
                  </button>}

                  {/* MANAGE ACCESS USERS TAB: only the real Admin can manage users. */}
                  {!accessUser && <button
                    onClick={() => {
                      setActiveTab("access-users");
                      setSelected(null);
                      setActivityMember(null);
                      setActivities([]);
                      setActivityError("");
                      setMobileMenuOpen(false);
                    }}
                    title="Manage Access Users"
                    className={`mt-2 flex w-full items-center gap-3 rounded-xl px-4 py-3 text-left text-sm font-bold transition md:justify-center md:px-0 lg:justify-start lg:px-4 ${
                      activeTab === "access-users"
                        ? "bg-[#00629b] text-white shadow-md"
                        : "text-slate-600 hover:bg-blue-50 hover:text-[#00629b]"
                    }`}
                  >
                    <ShieldCheck size={19} className="shrink-0" />
                    <span className="md:hidden lg:inline">
                      Manage Access Users
                    </span>
                  </button>}

                  {!accessUser && <button
                    onClick={() => {
                      setActiveTab("login-activity");
                      setSelected(null);
                      setActivityMember(null);
                      setMobileMenuOpen(false);
                    }}
                    title="User Login Activity"
                    className={`mt-2 flex w-full items-center gap-3 rounded-xl px-4 py-3 text-left text-sm font-bold transition md:justify-center md:px-0 lg:justify-start lg:px-4 ${
                      activeTab === "login-activity"
                        ? "bg-[#00629b] text-white shadow-md"
                        : "text-slate-600 hover:bg-blue-50 hover:text-[#00629b]"
                    }`}
                  >
                    <LoginIcon size={19} className="shrink-0" />
                    <span className="md:hidden lg:inline">User Login Activity</span>
                  </button>}
                </aside>

                {/* Main Content */}
                <div className="min-w-0 flex-1">

                  {/* ================================== */}
                  {/* MEMBER COURSE SCHEDULES */}
                  {/* ================================== */}
                  {activeTab === "schedules" && (
                    <div>
                      {/* MEMBER SCHEDULE LIST: visible only when no member is selected. */}
                      {!selected && (
                        <section className="overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm">
                        <div className="flex flex-col gap-4 border-b border-slate-100 p-5 sm:p-6 lg:flex-row lg:items-center lg:justify-between">
                          <div>
                            <h2 className="text-lg font-black text-[#092c45]">
                              Member Schedules
                            </h2>
                          </div>

                          {/* Search & Filter */}
                          <div className="flex w-full flex-col gap-3 sm:flex-row lg:w-auto">
                            <div className="relative flex-1 lg:w-64">
                              <Search
                                className="absolute left-3 top-3 text-slate-400"
                                size={17}
                              />

                              <input
                                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-3 text-sm outline-none transition focus:border-[#00629b] focus:bg-white focus:ring-4 focus:ring-blue-50"
                                placeholder="Search name or ID"
                                value={search}
                                onChange={(e) =>
                                  setSearch(e.target.value)
                                }
                              />
                            </div>

                            <select
                              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm outline-none transition focus:border-[#00629b] focus:bg-white sm:w-48"
                              value={role}
                              onChange={(e) =>
                                setRole(e.target.value)
                              }
                            >
                              <option value="all">All Roles</option>
                              {(!accessUser || accessUser.allowed_roles.includes("volunteer")) && <option value="volunteer">
                                Volunteer
                              </option>}
                              {(!accessUser || accessUser.allowed_roles.includes("lead_volunteer")) && <option value="lead_volunteer">
                                Lead Volunteer
                              </option>}
                              {(!accessUser || accessUser.allowed_roles.includes("executive")) && <option value="executive">
                                Executive
                              </option>}
                            </select>
                          </div>
                        </div>

                        {/* Member Rows */}
                        <div className="divide-y divide-slate-100">
                          {loading ? (
                            <div className="p-12 text-center">
                              <div className="mx-auto mb-3 h-8 w-8 animate-spin rounded-full border-4 border-blue-100 border-t-[#00629b]" />
                              <p className="text-sm text-slate-500">
                                Loading members...
                              </p>
                            </div>
                          ) : students.length === 0 ? (
                            <div className="p-12 text-center">
                              <Users
                                className="mx-auto mb-3 text-slate-300"
                                size={35}
                              />
                              <p className="font-bold text-slate-600">
                                No members found.
                              </p>
                              <p className="mt-1 text-xs text-slate-400">
                                Try changing your search or role filter.
                              </p>
                            </div>
                          ) : (
                            students.map((s) => (
                              <button
                                key={s.id}
                                onClick={() => {
                                  // Selecting a member switches from the list to that member's details.
                                  setSelected(s);
                                  setDay("Saturday");
                                }}
                                className={`flex w-full items-center justify-between gap-3 px-5 py-4 text-left transition hover:bg-blue-50/70 sm:px-6 ${
                                  (selected as StudentRow | null)?.id === s.id
                                    ? "border-l-4 border-[#00629b] bg-blue-50"
                                    : "border-l-4 border-transparent bg-white"
                                }`}
                              >
                                <div className="flex min-w-0 items-center gap-3">
                                  <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-blue-50 font-bold text-[#00629b]">
                                    {s.name.charAt(0).toUpperCase()}
                                  </div>

                                  <div className="min-w-0">
                                    <div className="truncate font-bold text-[#153247]">
                                      {s.name}
                                    </div>

                                    <div className="mt-1 text-xs text-slate-400">
                                      {s.courses.length} course(s)
                                    </div>
                                  </div>
                                </div>

                                <div className="shrink-0 text-right">
                                  <div className="font-mono text-xs font-bold text-[#00629b] sm:text-sm">
                                    ID: {s.student_id}
                                  </div>

                                  <span className="mt-1 inline-block rounded-full bg-slate-100 px-3 py-1 text-[10px] font-bold capitalize text-slate-600">
                                    {s.role.replaceAll("_", " ")}
                                  </span>
                                </div>
                              </button>
                            ))
                          )}
                        </div>
                        </section>
                      )}

                      {/* MEMBER SCHEDULE DETAILS: shows only the selected member. */}
                      {selected && (
                        <section className="mt-5 overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm">
                          <div className="h-1.5 bg-gradient-to-r from-[#00629b] to-cyan-400" />

                          <div className="p-5 sm:p-7">
                            {/* Member Header */}
                            <div className="mb-7 flex flex-wrap items-center justify-between gap-4">
                              <div>
                                <button
                                  onClick={() => setSelected(null)}
                                  className="mb-4 flex items-center gap-1.5 text-xs font-bold text-[#00629b] transition hover:gap-2.5"
                                >
                                  <ArrowLeft size={15} />
                                  Back to members
                                </button>

                                <h2 className="text-xl font-black text-[#092c45] sm:text-2xl">
                                  {selected.name}
                                </h2>

                                <p className="mt-1 text-sm text-slate-500">
                                  ID: {selected.student_id} ·{" "}
                                  {selected.role.replaceAll("_", " ")}
                                </p>
                              </div>

                              <div className="grid h-12 w-12 place-items-center rounded-xl bg-blue-50 text-[#00629b]">
                                <Clock3 size={24} />
                              </div>
                            </div>

                            {/* Availability Header */}
                            <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                              <div>
                                <h3 className="font-black text-[#092c45]">
                                  Daily Availability
                                </h3>

                                <p className="mt-1 text-xs text-slate-400">
                                  Select a day to view the member&apos;s schedule.
                                </p>
                              </div>

                              <select
                                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm outline-none transition focus:border-[#00629b] sm:w-48"
                                value={day}
                                onChange={(e) =>
                                  setDay(e.target.value as Day)
                                }
                              >
                                {DAYS.map((d) => (
                                  <option key={d}>{d}</option>
                                ))}
                              </select>
                            </div>

                            {/* Time Summary */}
                            <div className="mb-7 grid gap-3 sm:grid-cols-3">
                              <div className="rounded-2xl border border-emerald-100 bg-emerald-50/60 p-4">
                                <div className="flex items-center gap-2 text-xs font-bold text-emerald-700">
                                  <Clock3 size={15} />
                                  Total Free Time
                                </div>

                                <div className="mt-3 text-2xl font-black text-emerald-700">
                                  {formatDuration(freeMinutes)}
                                </div>
                              </div>

                              <div className="rounded-2xl border border-blue-100 bg-blue-50/60 p-4">
                                <div className="flex items-center gap-2 text-xs font-bold text-[#00629b]">
                                  <BookOpen size={15} />
                                  Total Class Time
                                </div>

                                <div className="mt-3 text-2xl font-black text-[#00629b]">
                                  {formatDuration(classMinutes)}
                                </div>
                              </div>

                              <div className="rounded-2xl border border-violet-100 bg-violet-50/60 p-4">
                                <div className="flex items-center gap-2 text-xs font-bold text-violet-700">
                                  <CalendarDays size={15} />
                                  Working Window
                                </div>

                                <div className="mt-3 text-2xl font-black text-violet-700">
                                  9 Hours
                                </div>
                              </div>
                            </div>

                            {/* Class Schedule */}
                            <div className="mb-7">
                              <div className="mb-3 flex items-center gap-2">
                                <CalendarDays
                                  size={17}
                                  className="text-[#00629b]"
                                />

                                <h3 className="font-black text-[#092c45]">
                                  Class Schedule
                                </h3>
                              </div>

                              {classes.length ? (
                                <div className="flex flex-wrap gap-2">
                                  {classes
                                    .sort((a, b) =>
                                      a.start_time.localeCompare(
                                        b.start_time
                                      )
                                    )
                                    .map((c) => (
                                      <span
                                        key={c.id}
                                        className="rounded-xl border border-orange-100 bg-orange-50 px-4 py-3 text-xs font-semibold text-orange-800"
                                      >
                                        <span className="mb-1 block font-bold">
                                          {c.course_name}
                                        </span>

                                        {formatTime(c.start_time)} –{" "}
                                        {formatTime(c.end_time)}
                                      </span>
                                    ))}
                                </div>
                              ) : (
                                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-5 text-center text-sm text-slate-500">
                                  No classes scheduled for {day}.
                                </div>
                              )}
                            </div>

                            {/* Available Free Slots */}
                            <div>
                              <div className="mb-3 flex items-center gap-2">
                                <BookOpen
                                  size={17}
                                  className="text-[#00629b]"
                                />

                                <h3 className="font-black text-[#092c45]">
                                  Available Free Slots
                                </h3>
                              </div>

                              <div className="overflow-hidden rounded-xl border border-slate-100">
                                <div className="overflow-x-auto">
                                  <table className="w-full text-left text-sm">
                                    <thead className="bg-slate-50 text-xs font-bold uppercase tracking-wider text-slate-500">
                                      <tr>
                                        <th className="px-5 py-4">
                                          Free Slot
                                        </th>
                                        <th className="px-5 py-4">
                                          Duration
                                        </th>
                                      </tr>
                                    </thead>

                                    <tbody className="divide-y divide-slate-100">
                                      {free.length ? (
                                        free.map((slot, i) => (
                                          <tr
                                            key={i}
                                            className="transition hover:bg-slate-50"
                                          >
                                            <td className="px-5 py-4 font-semibold text-[#153247]">
                                              {formatTime(slot.start)} –{" "}
                                              {formatTime(slot.end)}
                                            </td>

                                            <td className="px-5 py-4 font-bold text-emerald-700">
                                              {formatDuration(
                                                slot.durationMinutes
                                              )}
                                            </td>
                                          </tr>
                                        ))
                                      ) : (
                                        <tr>
                                          <td
                                            colSpan={2}
                                            className="px-5 py-8 text-center text-sm text-slate-400"
                                          >
                                            No free slots available.
                                          </td>
                                        </tr>
                                      )}
                                    </tbody>
                                  </table>
                                </div>
                              </div>
                            </div>
                          </div>
                        </section>
                      )}
                    </div>
                  )}

                  {/* ================================== */}
                  {/* MEMBER ACTIVITY */}
                  {/* ================================== */}
                  {activeTab === "activity" && (
                    <div>
                      {!activityMember ? (
                        <section className="overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm">
                          <div className="flex flex-col gap-4 border-b border-slate-100 p-5 sm:p-6 lg:flex-row lg:items-center lg:justify-between">
                            <div className="flex items-center gap-3">
                              <div className="rounded-xl bg-blue-50 p-3 text-[#00629b]">
                                <Activity size={22} />
                              </div>

                              <div>
                                <h2 className="text-lg font-black text-[#092c45]">
                                  Member Activity
                                </h2>
                              </div>
                            </div>

                            {/* Activity Member Search */}
                            <div className="relative w-full lg:w-64">
                              <Search
                                className="absolute left-3 top-3 text-slate-400"
                                size={17}
                              />

                              <input
                                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-3 text-sm outline-none transition focus:border-[#00629b] focus:bg-white focus:ring-4 focus:ring-blue-50"
                                placeholder="Search name or ID"
                                value={search}
                                onChange={(e) =>
                                  setSearch(e.target.value)
                                }
                              />
                            </div>
                          </div>

                          <div className="divide-y divide-slate-100">
                            {loading ? (
                              <div className="p-10 text-center text-sm text-slate-500">
                                Loading members...
                              </div>
                            ) : students.length === 0 ? (
                              <div className="p-10 text-center">
                                <Users
                                  className="mx-auto mb-3 text-slate-300"
                                  size={32}
                                />
                                <p className="font-bold text-slate-600">
                                  No members found.
                                </p>
                              </div>
                            ) : (
                              students.map((s) => (
                                <div
                                  key={s.id}
                                  className="flex flex-col gap-3 px-5 py-4 transition hover:bg-slate-50 sm:flex-row sm:items-center sm:justify-between"
                                >
                                  <div className="flex min-w-0 items-center gap-3">
                                    <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-blue-50 font-bold text-[#00629b]">
                                      {s.name.charAt(0).toUpperCase()}
                                    </div>

                                    <div className="min-w-0">
                                      <p className="truncate font-bold text-[#153247]">
                                        {s.name}
                                      </p>

                                      <p className="mt-1 font-mono text-xs text-slate-400">
                                        ID: {s.student_id}
                                      </p>

                                      <p className="mt-1 text-xs capitalize text-slate-500">
                                        {s.role.replaceAll("_", " ")}
                                      </p>
                                    </div>
                                  </div>

                                  <button
                                    onClick={() => loadActivities(s)}
                                    className="flex items-center justify-center gap-2 rounded-xl bg-[#00629b] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-[#004f7d]"
                                  >
                                    View Details
                                    <ChevronRight size={15} />
                                  </button>
                                </div>
                              ))
                            )}
                          </div>
                        </section>
                      ) : (
                        /* Activity Details */
                        <section className="overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm">
                          <div className="h-1.5 bg-gradient-to-r from-[#00629b] to-cyan-400" />

                          <div className="p-5 sm:p-6">
                            <button
                              onClick={() => {
                                setActivityMember(null);
                                setActivities([]);
                                setActivityError("");
                              }}
                              className="mb-5 flex items-center gap-2 text-xs font-bold text-[#00629b] hover:underline"
                            >
                              <ArrowLeft size={15} />
                              Back to Members
                            </button>

                            <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
                              <div>
                                <h2 className="text-xl font-black text-[#092c45]">
                                  {activityMember.name}
                                </h2>

                                <p className="mt-1 text-sm text-slate-500">
                                  ID: {activityMember.student_id}
                                </p>

                                <p className="mt-1 text-xs capitalize text-slate-400">
                                  {activityMember.role.replaceAll("_", " ")}
                                </p>
                              </div>

                              <button
                                onClick={() =>
                                  loadActivities(activityMember)
                                }
                                disabled={activityLoading}
                                className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
                              >
                                <RefreshCw
                                  size={14}
                                  className={
                                    activityLoading
                                      ? "animate-spin"
                                      : ""
                                  }
                                />
                                Refresh
                              </button>
                            </div>

                            {/* Activity Summary */}
                            <div className="mb-5 grid grid-cols-2 gap-3">
                              <div className="rounded-xl bg-blue-50 p-4">
                                <p className="text-xs font-bold text-[#00629b]">
                                  Total Activities
                                </p>
                                <p className="mt-2 text-2xl font-black text-[#092c45]">
                                  {activities.length}
                                </p>
                              </div>

                              <div className="rounded-xl bg-emerald-50 p-4">
                                <p className="text-xs font-bold text-emerald-700">
                                  Successful Activities
                                </p>
                                <p className="mt-2 text-2xl font-black text-emerald-800">
                                  {activities.filter((a) => a.success).length}
                                </p>
                              </div>
                            </div>

                            {activityError && (
                              <div className="mb-4 rounded-xl bg-rose-50 p-4 text-sm text-rose-600">
                                {activityError}
                              </div>
                            )}

                            {activityLoading ? (
                              <div className="p-10 text-center">
                                <div className="mx-auto mb-3 h-8 w-8 animate-spin rounded-full border-4 border-blue-100 border-t-[#00629b]" />
                                <p className="text-sm text-slate-500">
                                  Loading activity history...
                                </p>
                              </div>
                            ) : activities.length === 0 ? (
                              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-10 text-center">
                                <Activity
                                  className="mx-auto mb-3 text-slate-300"
                                  size={32}
                                />
                                <p className="font-bold text-slate-600">
                                  No activity found.
                                </p>
                                <p className="mt-1 text-xs text-slate-400">
                                  This member has no recorded activities yet.
                                </p>
                              </div>
                            ) : (
                              <div className="overflow-hidden rounded-xl border border-slate-100">
                                <div className="overflow-x-auto">
                                  <table className="w-full min-w-[750px] text-left text-sm">
                                    <thead className="bg-slate-50 text-xs font-bold uppercase tracking-wider text-slate-500">
                                      <tr>
                                        <th className="px-4 py-4">
                                          Activity
                                        </th>
                                        <th className="px-4 py-4">
                                          Date &amp; Time
                                        </th>
                                        <th className="px-4 py-4">
                                          IP Address
                                        </th>
                                        <th className="px-4 py-4">
                                          Browser
                                        </th>
                                        <th className="px-4 py-4">
                                          Device
                                        </th>
                                      </tr>
                                    </thead>

                                    <tbody className="divide-y divide-slate-100">
                                      {activities.map((activity) => (
                                        <tr
                                          key={activity.activity_id}
                                          className="transition hover:bg-slate-50"
                                        >
                                          <td className="px-4 py-4">
                                            <span
                                              className={`inline-flex rounded-full px-3 py-1 text-xs font-bold ${
                                                activity.activity_type === "CREATE"
                                                  ? "bg-emerald-50 text-emerald-700"
                                                  : "bg-blue-50 text-[#00629b]"
                                              }`}
                                            >
                                              {activity.activity_type}
                                            </span>

                                            {!activity.success && (
                                              <span className="ml-2 text-xs text-rose-500">
                                                Failed
                                              </span>
                                            )}
                                          </td>

                                          <td className="whitespace-nowrap px-4 py-4 text-xs font-medium text-slate-600">
                                            {new Date(
                                              activity.created_at
                                            ).toLocaleString("en-GB", {
                                              day: "2-digit",
                                              month: "short",
                                              year: "numeric",
                                              hour: "2-digit",
                                              minute: "2-digit",
                                              hour12: true,
                                              timeZone: "Asia/Dhaka",
                                            })}
                                          </td>

                                          <td className="px-4 py-4 font-mono text-xs text-slate-600">
                                            {activity.ip_address || "Unknown"}
                                          </td>

                                          <td className="px-4 py-4 text-xs text-slate-600">
                                            {activity.browser || "Unknown"}
                                          </td>

                                          <td className="px-4 py-4 text-xs text-slate-600">
                                            <div className="flex items-center gap-2">
                                              <Monitor
                                                size={15}
                                                className="shrink-0 text-slate-400"
                                              />
                                              {activity.device || "Unknown"}
                                            </div>
                                          </td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>
                              </div>
                            )}

                            <p className="mt-4 text-xs text-slate-400">
                              Showing latest activities first.
                            </p>
                          </div>
                        </section>
                      )}
                    </div>
                  )}
                  {/* ================================== */}
                  {/* MANAGE ACCESS USERS */}
                  {/* ================================== */}
                  {activeTab === "access-users" && (
                    <AccessUsersManager />
                  )}
                  {activeTab === "login-activity" && session && session !== "access-user" && (
                    <LoginActivityDashboard token={session} />
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      </main>
    </>
  );
}
