
"use client";

import { useCallback, useEffect, useState } from "react";
import { getBrowserSupabase } from "@/lib/supabase";
import {
  Plus,
  Search,
  Pencil,
  Power,
  X,
  Users,
  ShieldCheck,
  CalendarDays,
  Activity,
  Loader2,
  RefreshCw,
  Eye,
  EyeOff,
} from "lucide-react";

// ============================================
// TYPES
// ============================================

type AccessRole = "volunteer" | "lead_volunteer" | "executive";

type AccessUser = {
  id: number;
  name: string;
  email: string;
  allowed_roles: AccessRole[];
  can_view_schedules: boolean;
  can_view_activity: boolean;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

type AccessUserForm = {
  name: string;
  email: string;
  password: string;
  allowed_roles: AccessRole[];
  can_view_schedules: boolean;
  can_view_activity: boolean;
};

const ROLE_OPTIONS: {
  value: AccessRole;
  label: string;
}[] = [
  { value: "volunteer", label: "Volunteer" },
  { value: "lead_volunteer", label: "Lead Volunteer" },
  { value: "executive", label: "Executive" },
];

const EMPTY_FORM: AccessUserForm = {
  name: "",
  email: "",
  password: "",
  allowed_roles: ["volunteer"],
  can_view_schedules: true,
  can_view_activity: false,
};

// ============================================
// MAIN COMPONENT
// ============================================

export default function AccessUsersManager() {
  // ------------------------------------------
  // STATE
  // ------------------------------------------

  const [users, setUsers] = useState<AccessUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [search, setSearch] = useState("");

  const [showModal, setShowModal] = useState(false);
  const [editingUser, setEditingUser] = useState<AccessUser | null>(null);

  const [form, setForm] = useState<AccessUserForm>(EMPTY_FORM);
  const [showPassword, setShowPassword] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // ------------------------------------------
  // GET ADMIN ACCESS TOKEN
  // ------------------------------------------

  const getAdminToken = useCallback(async () => {
    const supabase = getBrowserSupabase();

    const {
      data: { session },
    } = await supabase.auth.getSession();

    return session?.access_token || "";
  }, []);

  // ------------------------------------------
  // LOAD ACCESS USERS
  // ------------------------------------------

  const loadUsers = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const token = await getAdminToken();

      if (!token) {
        throw new Error("Admin login required.");
      }

      const response = await fetch("/api/admin/access-users", {
        method: "GET",
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Could not load access users.");
      }

      setUsers(result.users || []);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong."
      );
    } finally {
      setLoading(false);
    }
  }, [getAdminToken]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  // ------------------------------------------
  // FORM HANDLERS
  // ------------------------------------------

  const updateForm = <K extends keyof AccessUserForm>(
    field: K,
    value: AccessUserForm[K]
  ) => {
    setForm((prev) => ({
      ...prev,
      [field]: value,
    }));
  };

  const toggleRole = (role: AccessRole) => {
    setForm((prev) => {
      const exists = prev.allowed_roles.includes(role);

      return {
        ...prev,
        allowed_roles: exists
          ? prev.allowed_roles.filter((item) => item !== role)
          : [...prev.allowed_roles, role],
      };
    });
  };

  // ------------------------------------------
  // OPEN CREATE MODAL
  // ------------------------------------------

  const openCreateModal = () => {
    setEditingUser(null);
    setForm(EMPTY_FORM);
    setError("");
    setSuccess("");
    setShowPassword(false);
    setShowModal(true);
  };

  // ------------------------------------------
  // OPEN EDIT MODAL
  // ------------------------------------------

  const openEditModal = (user: AccessUser) => {
    setEditingUser(user);

    setForm({
      name: user.name,
      email: user.email,
      password: "",
      allowed_roles: user.allowed_roles || [],
      can_view_schedules: user.can_view_schedules,
      can_view_activity: user.can_view_activity,
    });

    setError("");
    setSuccess("");
    setShowPassword(false);
    setShowModal(true);
  };

  // ------------------------------------------
  // CLOSE MODAL
  // ------------------------------------------

  const closeModal = () => {
    if (saving) return;

    setShowModal(false);
    setEditingUser(null);
    setForm(EMPTY_FORM);
    setError("");
    setShowPassword(false);
  };

  // ------------------------------------------
  // SAVE ACCESS USER
  // CREATE / UPDATE
  // ------------------------------------------

  const handleSave = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    setError("");
    setSuccess("");

    if (!form.name.trim() || !form.email.trim()) {
      setError("Name and email are required.");
      return;
    }

    if (!editingUser && !form.password) {
      setError("Password is required.");
      return;
    }

    if (form.password && form.password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }

    if (form.allowed_roles.length === 0) {
      setError("Please select at least one allowed role.");
      return;
    }

    if (!form.can_view_schedules && !form.can_view_activity) {
      setError("Please enable at least one permission.");
      return;
    }

    try {
      setSaving(true);

      const token = await getAdminToken();

      if (!token) {
        throw new Error("Admin login required.");
      }

      const payload = {
        name: form.name.trim(),
        email: form.email.trim().toLowerCase(),
        allowed_roles: form.allowed_roles,
        can_view_schedules: form.can_view_schedules,
        can_view_activity: form.can_view_activity,
        ...(form.password ? { password: form.password } : {}),
        ...(editingUser ? { id: editingUser.id } : {}),
      };

      const response = await fetch("/api/admin/access-users", {
        method: editingUser ? "PATCH" : "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Could not save access user.");
      }

      setSuccess(
        editingUser
          ? "Access user updated successfully."
          : "Access user created successfully."
      );

      setShowModal(false);
      setEditingUser(null);
      setForm(EMPTY_FORM);

      await loadUsers();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong."
      );
    } finally {
      setSaving(false);
    }
  };

  // ------------------------------------------
  // TOGGLE ACTIVE / INACTIVE
  // ------------------------------------------

  const toggleStatus = async (user: AccessUser) => {
    const nextStatus = !user.is_active;

    const confirmed = window.confirm(
      `Are you sure you want to ${
        nextStatus ? "activate" : "deactivate"
      } ${user.name}?`
    );

    if (!confirmed) return;

    try {
      setError("");
      setSuccess("");

      const token = await getAdminToken();

      if (!token) {
        throw new Error("Admin login required.");
      }

      const response = await fetch("/api/admin/access-users", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          id: user.id,
          is_active: nextStatus,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Could not update account status.");
      }

      setSuccess(
        `${user.name} has been ${
          nextStatus ? "activated" : "deactivated"
        }.`
      );

      await loadUsers();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong."
      );
    }
  };

  // ------------------------------------------
  // SEARCH FILTER
  // ------------------------------------------

  const filteredUsers = users.filter((user) => {
    const keyword = search.toLowerCase();

    return (
      user.name.toLowerCase().includes(keyword) ||
      user.email.toLowerCase().includes(keyword) ||
      user.allowed_roles.some((role) =>
        role.toLowerCase().includes(keyword)
      )
    );
  });

  // ============================================
  // UI: PAGE HEADER
  // ============================================

  return (
    <div className="space-y-6">

      {/* ========================================
          PAGE HEADER
      ======================================== */}

      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
              <ShieldCheck size={21} />
            </div>

            <div>
              <h2 className="text-xl font-bold text-gray-900">
                Manage Access Users
              </h2>

              <p className="text-sm text-gray-500">
                Manage login accounts, roles and permissions.
              </p>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700"
        >
          <Plus size={18} />
          Create Access User
        </button>
      </div>

      {/* ========================================
          SUMMARY CARDS
          Edit card design only in this section
      ======================================== */}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">

        {/* Total Users Card */}
        <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-500">
                Total Access Users
              </p>

              <p className="mt-2 text-3xl font-bold text-gray-900">
                {users.length}
              </p>
            </div>

            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
              <Users size={23} />
            </div>
          </div>
        </div>

        {/* Active Users Card */}
        <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-500">
                Active Users
              </p>

              <p className="mt-2 text-3xl font-bold text-gray-900">
                {users.filter((user) => user.is_active).length}
              </p>
            </div>

            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <ShieldCheck size={23} />
            </div>
          </div>
        </div>

        {/* Inactive Users Card */}
        <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-500">
                Inactive Users
              </p>

              <p className="mt-2 text-3xl font-bold text-gray-900">
                {users.filter((user) => !user.is_active).length}
              </p>
            </div>

            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
              <Power size={23} />
            </div>
          </div>
        </div>
      </div>

      {/* ========================================
          SUCCESS MESSAGE
      ======================================== */}

      {success && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700">
          {success}
        </div>
      )}

      {/* ========================================
          ERROR MESSAGE
      ======================================== */}

      {error && !showModal && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
          {error}
        </div>
      )}

      {/* ========================================
          USER LIST SECTION
      ======================================== */}

      <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">

        {/* List Header */}
        <div className="flex flex-col gap-4 border-b border-gray-100 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="font-bold text-gray-900">
              Access User Accounts
            </h3>

            <p className="mt-1 text-sm text-gray-500">
              {filteredUsers.length} user(s) found
            </p>
          </div>

          {/* Search */}
          <div className="relative w-full sm:max-w-xs">
            <Search
              size={17}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
            />

            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, email or role..."
              className="w-full rounded-xl border border-gray-200 py-2.5 pl-10 pr-4 text-sm outline-none transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
            />
          </div>
        </div>

        {/* Loading */}
        {loading ? (
          <div className="flex min-h-52 items-center justify-center">
            <Loader2 className="animate-spin text-indigo-600" size={28} />
          </div>
        ) : filteredUsers.length === 0 ? (
          /* Empty State */
          <div className="flex min-h-60 flex-col items-center justify-center px-5 text-center">
            <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gray-100 text-gray-400">
              <Users size={27} />
            </div>

            <h4 className="font-semibold text-gray-800">
              No Access Users Found
            </h4>

            <p className="mt-1 max-w-sm text-sm text-gray-500">
              {search
                ? "Try another search keyword."
                : "Create your first Access User to get started."}
            </p>

            {!search && (
              <button
                type="button"
                onClick={openCreateModal}
                className="mt-4 inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
              >
                <Plus size={16} />
                Create User
              </button>
            )}
          </div>
        ) : (
          /* User Cards */
          <div className="divide-y divide-gray-100">

            {filteredUsers.map((user) => (
              <div
                key={user.id}
                className="p-5 transition hover:bg-gray-50/70"
              >
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">

                  {/* User Information */}
                  <div className="flex min-w-0 items-start gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-sm font-bold uppercase text-indigo-700">
                      {user.name.slice(0, 2)}
                    </div>

                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="truncate font-bold text-gray-900">
                          {user.name}
                        </h4>

                        <span
                          className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                            user.is_active
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-red-50 text-red-700"
                          }`}
                        >
                          {user.is_active ? "Active" : "Inactive"}
                        </span>
                      </div>

                      <p className="mt-1 break-all text-sm text-gray-500">
                        {user.email}
                      </p>

                      {/* Allowed Roles */}
                      <div className="mt-3 flex flex-wrap gap-2">
                        {user.allowed_roles.map((role) => {
                          const label =
                            ROLE_OPTIONS.find(
                              (option) => option.value === role
                            )?.label || role;

                          return (
                            <span
                              key={role}
                              className="rounded-lg bg-gray-100 px-2.5 py-1 text-xs font-medium text-gray-700"
                            >
                              {label}
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* Permissions and Actions */}
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between lg:justify-end">

                    {/* Permission Indicators */}
                    <div className="flex flex-wrap gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-medium ${
                          user.can_view_schedules
                            ? "bg-blue-50 text-blue-700"
                            : "bg-gray-100 text-gray-400"
                        }`}
                      >
                        <CalendarDays size={14} />
                        Schedules
                      </span>

                      <span
                        className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-medium ${
                          user.can_view_activity
                            ? "bg-purple-50 text-purple-700"
                            : "bg-gray-100 text-gray-400"
                        }`}
                      >
                        <Activity size={14} />
                        Activity
                      </span>
                    </div>

                    {/* Action Buttons */}
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openEditModal(user)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 px-3 py-2 text-sm font-medium text-gray-700 transition hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-700"
                      >
                        <Pencil size={15} />
                        Edit
                      </button>

                      <button
                        type="button"
                        onClick={() => toggleStatus(user)}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-sm font-medium transition ${
                          user.is_active
                            ? "border-red-200 text-red-600 hover:bg-red-50"
                            : "border-emerald-200 text-emerald-700 hover:bg-emerald-50"
                        }`}
                      >
                        <Power size={15} />
                        {user.is_active ? "Deactivate" : "Activate"}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Footer */}
        {!loading && users.length > 0 && (
          <div className="flex flex-col gap-2 border-t border-gray-100 bg-gray-50/70 px-5 py-3 text-xs text-gray-500 sm:flex-row sm:items-center sm:justify-between">
            <span>
              Showing {filteredUsers.length} of {users.length} access users
            </span>

            <button
              type="button"
              onClick={loadUsers}
              className="inline-flex items-center gap-1.5 self-start font-medium text-indigo-600 hover:text-indigo-800 sm:self-auto"
            >
              <RefreshCw size={13} />
              Refresh List
            </button>
          </div>
        )}
      </div>

      {/* ========================================
          CREATE / EDIT MODAL
          Edit modal design only in this section
      ======================================== */}

      {showModal && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-black/50 p-4 backdrop-blur-sm"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) closeModal();
          }}
        >
          <div className="my-auto w-full max-w-2xl overflow-hidden rounded-2xl bg-white shadow-2xl">

            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-gray-100 px-5 py-4 sm:px-6">
              <div>
                <h3 className="text-lg font-bold text-gray-900">
                  {editingUser ? "Edit Access User" : "Create Access User"}
                </h3>

                <p className="mt-1 text-sm text-gray-500">
                  Configure account details and access permissions.
                </p>
              </div>

              <button
                type="button"
                onClick={closeModal}
                disabled={saving}
                className="rounded-lg p-2 text-gray-400 transition hover:bg-gray-100 hover:text-gray-700"
              >
                <X size={20} />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleSave}>

              <div className="max-h-[70vh] space-y-6 overflow-y-auto p-5 sm:p-6">

                {/* Modal Error */}
                {error && (
                  <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                    {error}
                  </div>
                )}

                {/* BASIC INFORMATION */}
                <section className="space-y-4">
                  <div className="flex items-center gap-2 border-b border-gray-100 pb-2">
                    <Users size={17} className="text-indigo-600" />
                    <h4 className="text-sm font-bold text-gray-900">
                      Account Information
                    </h4>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">

                    {/* Name */}
                    <div>
                      <label className="mb-1.5 block text-sm font-medium text-gray-700">
                        Full Name *
                      </label>

                      <input
                        type="text"
                        required
                        value={form.name}
                        onChange={(e) =>
                          updateForm("name", e.target.value)
                        }
                        placeholder="Enter full name"
                        className="w-full rounded-xl border border-gray-200 px-3.5 py-3 text-sm outline-none transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
                      />
                    </div>

                    {/* Email */}
                    <div>
                      <label className="mb-1.5 block text-sm font-medium text-gray-700">
                        Email Address *
                      </label>

                      <input
                        type="email"
                        required
                        value={form.email}
                        onChange={(e) =>
                          updateForm("email", e.target.value)
                        }
                        placeholder="user@example.com"
                        className="w-full rounded-xl border border-gray-200 px-3.5 py-3 text-sm outline-none transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
                      />
                    </div>

                    {/* Password */}
                    <div className="sm:col-span-2">
                      <label className="mb-1.5 block text-sm font-medium text-gray-700">
                        Password {editingUser ? "(Optional)" : "*"}
                      </label>

                      <div className="relative">
                        <input
                          type={showPassword ? "text" : "password"}
                          required={!editingUser}
                          minLength={6}
                          value={form.password}
                          onChange={(e) =>
                            updateForm("password", e.target.value)
                          }
                          placeholder={
                            editingUser
                              ? "Leave blank to keep current password"
                              : "Enter password (minimum 6 characters)"
                          }
                          className="w-full rounded-xl border border-gray-200 px-3.5 py-3 pr-11 text-sm outline-none transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
                        />

                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700"
                        >
                          {showPassword ? (
                            <EyeOff size={18} />
                          ) : (
                            <Eye size={18} />
                          )}
                        </button>
                      </div>

                      {editingUser && (
                        <p className="mt-1.5 text-xs text-gray-500">
                          Leave blank if you do not want to change the password.
                        </p>
                      )}
                    </div>
                  </div>
                </section>

                {/* ROLE PERMISSIONS */}
                <section className="space-y-4">
                  <div className="flex items-center gap-2 border-b border-gray-100 pb-2">
                    <ShieldCheck size={17} className="text-indigo-600" />
                    <h4 className="text-sm font-bold text-gray-900">
                      Allowed Member Roles
                    </h4>
                  </div>

                  <p className="text-sm text-gray-500">
                    Select which member roles this user is allowed to access.
                  </p>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    {ROLE_OPTIONS.map((role) => {
                      const checked = form.allowed_roles.includes(role.value);

                      return (
                        <label
                          key={role.value}
                          className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3.5 transition ${
                            checked
                              ? "border-indigo-300 bg-indigo-50"
                              : "border-gray-200 bg-white hover:bg-gray-50"
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleRole(role.value)}
                            className="h-4 w-4 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
                          />

                          <span className="text-sm font-medium text-gray-800">
                            {role.label}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </section>

                {/* PAGE PERMISSIONS */}
                <section className="space-y-4">
                  <div className="flex items-center gap-2 border-b border-gray-100 pb-2">
                    <Activity size={17} className="text-indigo-600" />
                    <h4 className="text-sm font-bold text-gray-900">
                      Page Permissions
                    </h4>
                  </div>

                  <p className="text-sm text-gray-500">
                    Select which dashboard sections this user can access.
                  </p>

                  {/* Schedule Permission */}
                  <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-gray-200 p-4 transition hover:bg-gray-50">
                    <input
                      type="checkbox"
                      checked={form.can_view_schedules}
                      onChange={(e) =>
                        updateForm("can_view_schedules", e.target.checked)
                      }
                      className="mt-1 h-4 w-4 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
                    />

                    <div className="flex-1">
                      <div className="flex items-center gap-2">
                        <CalendarDays size={17} className="text-blue-600" />

                        <span className="text-sm font-semibold text-gray-900">
                          Member Course Schedules
                        </span>
                      </div>

                      <p className="mt-1 text-xs text-gray-500">
                        Allow this user to view permitted members&apos; activity history.
                      </p>
                    </div>
                  </label>

                  {/* Activity Permission */}
                  <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-gray-200 p-4 transition hover:bg-gray-50">
                    <input
                      type="checkbox"
                      checked={form.can_view_activity}
                      onChange={(e) =>
                        updateForm("can_view_activity", e.target.checked)
                      }
                      className="mt-1 h-4 w-4 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
                    />

                    <div className="flex-1">
                      <div className="flex items-center gap-2">
                        <Activity size={17} className="text-purple-600" />

                        <span className="text-sm font-semibold text-gray-900">
                          Member Activity
                        </span>
                      </div>

                      <p className="mt-1 text-xs text-gray-500">
                        Allow this user to view permitted members&apos; activity history.
                      </p>
                    </div>
                  </label>
                </section>

                {/* PERMISSION NOTE */}
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5">
                  <p className="text-xs leading-relaxed text-amber-800">
                    <strong>Note:</strong> These permissions will be enforced
                    by the server APIs as well as the dashboard UI. Do not rely
                    on hiding menu items alone for access control.
                  </p>
                </div>
              </div>

              {/* Modal Footer */}
              <div className="flex flex-col-reverse gap-3 border-t border-gray-100 bg-gray-50 px-5 py-4 sm:flex-row sm:justify-end sm:px-6">

                <button
                  type="button"
                  onClick={closeModal}
                  disabled={saving}
                  className="rounded-xl border border-gray-200 bg-white px-5 py-2.5 text-sm font-semibold text-gray-700 transition hover:bg-gray-100 disabled:opacity-50"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {saving ? (
                    <>
                      <Loader2 size={17} className="animate-spin" />
                      Saving...
                    </>
                  ) : (
                    <>
                      <ShieldCheck size={17} />
                      {editingUser ? "Save Changes" : "Create User"}
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
