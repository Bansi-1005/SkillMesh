import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ShieldCheck,
  Search,
  RefreshCw,
  LoaderCircle,
  AlertCircle,
  CheckCircle2,
  Pencil,
  X,
  Users,
  Power,
  Shield,
  LockKeyhole,
  Save,
  RotateCcw,
} from "lucide-react";

import DashboardLayout from "../../components/DashboardLayout";

const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || "http://localhost:5182"
).replace(/\/+$/, "");

function getAccessToken() {
  return (
    localStorage.getItem("skillmesh_token") ||
    localStorage.getItem("token") ||
    localStorage.getItem("accessToken") ||
    ""
  );
}

function getErrorMessage(data, fallback) {
  if (typeof data === "string" && data.trim()) {
    return data;
  }

  if (data?.message) return data.message;
  if (data?.Message) return data.Message;
  if (data?.detail) return data.detail;
  if (data?.title) return data.title;

  if (data?.errors && typeof data.errors === "object") {
    const messages = Object.values(data.errors)
      .flat()
      .filter(Boolean);

    if (messages.length > 0) {
      return messages.join(" ");
    }
  }

  return fallback;
}

async function readResponse(response) {
  const text = await response.text();

  if (!text) return null;

  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

function getCreatedDate(value) {
  if (!value) return "—";

  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleDateString();
}

function getRoleAccessDescription(roleName) {
  const normalizedRole = String(roleName || "")
    .trim()
    .toLowerCase()
    .replace(/[\s_-]/g, "");

  if (normalizedRole === "superadmin") {
    return [
      "Manage platform users and role configuration.",
      "Manage shared skill categories, skills, and skill levels.",
      "Manage platform-wide learning resources and settings.",
    ];
  }

  if (normalizedRole === "admin") {
    return [
      "Manage shared learning content and courses.",
      "Manage skills, assessments, and learning resources.",
      "Maintain learning paths and projects.",
    ];
  }

  if (normalizedRole === "learner") {
    return [
      "Maintain a personal learning and skill profile.",
      "Select career goals and follow learning paths.",
      "Complete assessments, courses, and projects.",
    ];
  }

  return [
    "No application-specific access description is configured for this role.",
  ];
}

function getRoleBadgeClass(roleName) {
  const normalizedRole = String(roleName || "")
    .trim()
    .toLowerCase()
    .replace(/[\s_-]/g, "");

  if (normalizedRole === "superadmin") {
    return "bg-purple-50 text-purple-700";
  }

  if (normalizedRole === "admin") {
    return "bg-indigo-50 text-indigo-700";
  }

  if (normalizedRole === "learner") {
    return "bg-amber-50 text-amber-700";
  }

  return "bg-slate-100 text-slate-700";
}

function SuccessMessage({ message, onDismiss }) {
  if (!message) return null;

  return (
    <div
      role="status"
      className="mt-5 flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800"
    >
      <CheckCircle2
        size={19}
        className="mt-0.5 shrink-0"
      />

      <div className="min-w-0 flex-1">
        <p className="font-semibold">Success</p>
        <p className="mt-1 break-words">{message}</p>
      </div>

      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss success message"
        className="rounded-lg p-1 transition hover:bg-emerald-100"
      >
        <X size={17} />
      </button>
    </div>
  );
}

function ErrorMessage({ message, onRetry }) {
  if (!message) return null;

  return (
    <div
      role="alert"
      className="mt-5 flex items-start gap-3 rounded-xl border border-red-100 bg-red-50 p-4 text-sm text-red-700"
    >
      <AlertCircle
        size={19}
        className="mt-0.5 shrink-0"
      />

      <div className="min-w-0 flex-1">
        <p className="break-words">{message}</p>

        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="mt-2 font-semibold underline"
          >
            Try again
          </button>
        )}
      </div>
    </div>
  );
}

export default function RoleAccess() {
  const [roles, setRoles] = useState([]);
  const [search, setSearch] = useState("");

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [editingRole, setEditingRole] = useState(null);

  const [form, setForm] = useState({
    description: "",
    isActive: true,
  });

  // Automatically dismiss success messages.
  useEffect(() => {
    if (!success) return undefined;

    const timeoutId = window.setTimeout(() => {
      setSuccess("");
    }, 4000);

    return () => window.clearTimeout(timeoutId);
  }, [success]);

  // Load roles from the backend.
  const loadRoles = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const token = getAccessToken();

      if (!token) {
        throw new Error(
          "Login token not found. Please log in again as Super Admin."
        );
      }

      const response = await fetch(
        `${API_BASE_URL}/api/RoleAccess`,
        {
          method: "GET",
          headers: {
            Accept: "application/json",
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const data = await readResponse(response);

      if (!response.ok) {
        throw new Error(
          response.status === 401
            ? "Your session has expired. Please log in again."
            : response.status === 403
              ? "Only a Super Admin can access Role & Access."
              : getErrorMessage(
                  data,
                  "Could not load roles."
                )
        );
      }

      if (!Array.isArray(data)) {
        throw new Error(
          "The roles API did not return an array. Check the endpoint in Swagger."
        );
      }

      setRoles(data);
    } catch (err) {
      setError(
        err instanceof TypeError
          ? "Cannot connect to the backend. Check the API URL and whether the backend is running."
          : err.message || "Could not load roles."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRoles();
  }, [loadRoles]);

  // Start editing the selected role.
  function handleEditRole(role) {
    setEditingRole(role);

    setForm({
      description:
        role.description ?? role.Description ?? "",
      isActive:
        role.isActive ?? role.IsActive ?? false,
    });

    setError("");
    setSuccess("");
  }

  // Cancel editing.
  function cancelEdit() {
    setEditingRole(null);

    setForm({
      description: "",
      isActive: true,
    });

    setError("");
  }

  // Handle form changes.
  function handleChange(event) {
    const { name, value, checked, type } = event.target;

    setForm((previous) => ({
      ...previous,
      [name]: type === "checkbox" ? checked : value,
    }));

    setError("");
  }

  // Save role description and status.
  async function handleSubmit(event) {
    event.preventDefault();

    if (!editingRole) return;

    setError("");
    setSuccess("");

    const roleId =
      editingRole.roleId ?? editingRole.RoleId;

    const roleName =
      editingRole.roleName ?? editingRole.RoleName;

    if (!roleId) {
      setError("The selected role does not have a valid role ID.");
      return;
    }

    // Warn before disabling a role assigned to existing users.
    const userCount = Number(
      editingRole.userCount ?? editingRole.UserCount ?? 0
    );

    if (!form.isActive && userCount > 0) {
      setError(
        `This role is assigned to ${userCount} user(s). Your current database design does not automatically prevent these users from accessing the application when the role is deactivated. Update your authentication and authorization checks before disabling this role.`
      );

      return;
    }

    const token = getAccessToken();

    if (!token) {
      setError("Please log in again as Super Admin.");
      return;
    }

    setSaving(true);

    try {
      const response = await fetch(
        `${API_BASE_URL}/api/RoleAccess/${roleId}`,
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            description: form.description.trim() || null,
            isActive: form.isActive,
          }),
        }
      );

      const data = await readResponse(response);

      if (!response.ok) {
        throw new Error(
          response.status === 401
            ? "Your session has expired. Please log in again."
            : response.status === 403
              ? "Only a Super Admin can update roles."
              : getErrorMessage(
                  data,
                  "Could not update the role."
                )
        );
      }

      setSuccess(`${roleName} updated successfully.`);
      setEditingRole(null);

      setForm({
        description: "",
        isActive: true,
      });

      await loadRoles();
    } catch (err) {
      setError(
        err instanceof TypeError
          ? "Cannot connect to the backend. Check the API URL and CORS settings."
          : err.message || "Could not update the role."
      );
    } finally {
      setSaving(false);
    }
  }

  // Search roles.
  const filteredRoles = useMemo(() => {
    const query = search.trim().toLowerCase();

    return roles.filter((role) => {
      const roleName =
        role.roleName ?? role.RoleName ?? "";

      const description =
        role.description ?? role.Description ?? "";

      return `${roleName} ${description}`
        .toLowerCase()
        .includes(query);
    });
  }, [roles, search]);

  const totalRoles = roles.length;

  const activeRoles = roles.filter(
    (role) => role.isActive ?? role.IsActive
  ).length;

  const inactiveRoles = totalRoles - activeRoles;

  const totalUsers = roles.reduce(
    (total, role) =>
      total +
      Number(role.userCount ?? role.UserCount ?? 0),
    0
  );

  return (
    <DashboardLayout
      role="Super Admin"
      title="Role & Access"
    >
      {/* Page heading */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm text-slate-500">
            Platform administration
          </p>

          <h1 className="mt-2 text-3xl font-bold text-[#17233F]">
            Role & Access
          </h1>

          <p className="mt-2 text-slate-500">
            View platform roles and manage their descriptions and status.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start rounded-xl bg-indigo-50 px-4 py-3 text-sm font-semibold text-indigo-700">
          <ShieldCheck size={19} />
          Super Admin access
        </div>
      </div>

      {/* Summary cards */}
      <section className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          {
            label: "Total Roles",
            value: totalRoles,
            icon: Shield,
            color: "bg-indigo-50 text-indigo-600",
          },
          {
            label: "Active Roles",
            value: activeRoles,
            icon: CheckCircle2,
            color: "bg-emerald-50 text-emerald-600",
          },
          {
            label: "Inactive Roles",
            value: inactiveRoles,
            icon: Power,
            color: "bg-rose-50 text-rose-600",
          },
          {
            label: "Users Assigned",
            value: totalUsers,
            icon: Users,
            color: "bg-amber-50 text-amber-600",
          },
        ].map(({ label, value, icon: Icon, color }) => (
          <div
            key={label}
            className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm"
          >
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-400">
                {label}
              </p>

              <span className={`rounded-xl p-2 ${color}`}>
                <Icon size={19} />
              </span>
            </div>

            <p className="mt-5 text-3xl font-bold text-[#17233F]">
              {loading ? "—" : value}
            </p>
          </div>
        ))}
      </section>

      {/* Role edit form */}
      {editingRole && (
        <section className="mt-6 rounded-2xl border border-slate-100 bg-white p-5 shadow-sm sm:p-8">
          <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-5">
            <div className="flex items-start gap-3">
              <span className="rounded-xl bg-indigo-50 p-3 text-indigo-600">
                <Pencil size={22} />
              </span>

              <div>
                <h2 className="text-xl font-bold text-[#17233F]">
                  Edit Role
                </h2>

                <p className="mt-1 text-sm text-slate-500">
                  Update the selected role's description and status.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={cancelEdit}
              disabled={saving}
              aria-label="Close edit form"
              className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 disabled:opacity-50"
            >
              <X size={19} />
            </button>
          </div>

          <ErrorMessage message={error} />

          <form
            onSubmit={handleSubmit}
            className="mt-6 space-y-5"
          >
            <div>
              <label
                htmlFor="roleName"
                className="mb-2 block text-sm font-semibold text-slate-700"
              >
                Role Name
              </label>

              <input
                id="roleName"
                type="text"
                readOnly
                value={
                  editingRole.roleName ??
                  editingRole.RoleName ??
                  ""
                }
                className="w-full cursor-not-allowed rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-500"
              />

              <p className="mt-2 text-xs text-slate-500">
                Built-in role names cannot be changed from this page.
              </p>
            </div>

            <div>
              <label
                htmlFor="description"
                className="mb-2 block text-sm font-semibold text-slate-700"
              >
                Description
              </label>

              <textarea
                id="description"
                name="description"
                rows={4}
                maxLength={250}
                value={form.description}
                onChange={handleChange}
                placeholder="Describe the purpose of this role..."
                className="w-full resize-y rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
              />

              <p className="mt-2 text-xs text-slate-500">
                Maximum 250 characters.
              </p>
            </div>

            <label className="flex items-start gap-3 rounded-xl border border-slate-200 p-4">
              <input
                type="checkbox"
                name="isActive"
                checked={form.isActive}
                onChange={handleChange}
                className="mt-1 h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />

              <span>
                <span className="block text-sm font-semibold text-slate-700">
                  Active role
                </span>

                <span className="mt-1 block text-xs leading-5 text-slate-500">
                  Deactivating a role does not automatically revoke existing JWTs or block users. Your backend must enforce the role's active status.
                </span>
              </span>
            </label>

            <div className="flex flex-col-reverse gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={cancelEdit}
                disabled={saving}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 px-5 py-3 text-sm font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
              >
                <RotateCcw size={17} />
                Cancel
              </button>

              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#5540F5] px-5 py-3 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-60"
              >
                {saving ? (
                  <>
                    <LoaderCircle
                      size={18}
                      className="animate-spin"
                    />
                    Saving...
                  </>
                ) : (
                  <>
                    <Save size={18} />
                    Save Changes
                  </>
                )}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Role list */}
      <section className="mt-6 rounded-2xl border border-slate-100 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-bold text-[#17233F]">
              Platform Roles
            </h2>

            <p className="mt-1 text-sm text-slate-500">
              Roles configured in the SkillMesh database.
            </p>
          </div>

          <button
            type="button"
            onClick={loadRoles}
            disabled={loading || saving}
            className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw
              size={16}
              className={loading ? "animate-spin" : ""}
            />
            Refresh
          </button>
        </div>

        <SuccessMessage
          message={success}
          onDismiss={() => setSuccess("")}
        />

        {!editingRole && (
          <ErrorMessage
            message={error}
            onRetry={loadRoles}
          />
        )}

        {/* Search */}
        <div className="mt-5">
          <div className="relative">
            <Search
              size={18}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />

            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search role name or description..."
              className="w-full rounded-xl border border-slate-200 py-3 pl-10 pr-4 text-sm outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
            />
          </div>
        </div>

        {loading && (
          <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500">
            <LoaderCircle
              size={20}
              className="animate-spin"
            />
            Loading roles...
          </div>
        )}

        {!loading && !error && (
          <div className="mt-5 overflow-x-auto rounded-xl border border-slate-100">
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-semibold">
                    Role
                  </th>

                  <th className="px-4 py-3 font-semibold">
                    Description
                  </th>

                  <th className="px-4 py-3 font-semibold">
                    Users
                  </th>

                  <th className="px-4 py-3 font-semibold">
                    Status
                  </th>

                  <th className="px-4 py-3 font-semibold">
                    Created
                  </th>

                  <th className="px-4 py-3 font-semibold">
                    Actions
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100">
                {filteredRoles.map((role) => {
                  const roleId =
                    role.roleId ?? role.RoleId;

                  const roleName =
                    role.roleName ?? role.RoleName ?? "Unknown";

                  const description =
                    role.description ?? role.Description ?? "";

                  const isActive =
                    role.isActive ?? role.IsActive ?? false;

                  const userCount = Number(
                    role.userCount ?? role.UserCount ?? 0
                  );

                  const createdAt =
                    role.createdAt ?? role.CreatedAt;

                  return (
                    <tr
                      key={roleId}
                      className="transition hover:bg-slate-50"
                    >
                      <td className="px-4 py-4">
                        <div className="flex items-center gap-3">
                          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                            <ShieldCheck size={19} />
                          </span>

                          <div>
                            <p className="font-semibold text-[#17233F]">
                              {roleName}
                            </p>

                            <p className="mt-1 text-xs text-slate-400">
                              Role ID: {roleId}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="max-w-xs px-4 py-4 text-slate-600">
                        <p className="break-words">
                          {description || "No description provided."}
                        </p>
                      </td>

                      <td className="px-4 py-4">
                        <span className="inline-flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-2 font-semibold text-slate-700">
                          <Users size={15} />
                          {userCount}
                        </span>
                      </td>

                      <td className="px-4 py-4">
                        <span
                          className={`inline-flex items-center gap-2 whitespace-nowrap rounded-full px-3 py-1 text-xs font-semibold ${
                            isActive
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-rose-50 text-rose-700"
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              isActive
                                ? "bg-emerald-500"
                                : "bg-rose-500"
                            }`}
                          />

                          {isActive ? "Active" : "Inactive"}
                        </span>
                      </td>

                      <td className="whitespace-nowrap px-4 py-4 text-slate-600">
                        {getCreatedDate(createdAt)}
                      </td>

                      <td className="px-4 py-4">
                        <button
                          type="button"
                          onClick={() => handleEditRole(role)}
                          disabled={saving}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 px-3 py-2 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-50 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <Pencil size={14} />
                          Edit
                        </button>
                      </td>
                    </tr>
                  );
                })}

                {filteredRoles.length === 0 && (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-4 py-10 text-center text-slate-500"
                    >
                      {roles.length === 0
                        ? "No roles were returned by the API."
                        : "No roles match your search."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Access overview */}
      <section className="mt-6 rounded-2xl border border-slate-100 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex items-start gap-3">
          <span className="rounded-xl bg-purple-50 p-3 text-purple-600">
            <LockKeyhole size={22} />
          </span>

          <div>
            <h2 className="text-lg font-bold text-[#17233F]">
              Role Access Overview
            </h2>

            <p className="mt-1 text-sm text-slate-500">
              Intended responsibilities of the three built-in SkillMesh roles.
            </p>
          </div>
        </div>

        <div className="mt-5 grid gap-4 lg:grid-cols-3">
          {[
            {
              name: "Super Admin",
              icon: ShieldCheck,
              color: "bg-purple-50 text-purple-700",
            },
            {
              name: "Admin",
              icon: Shield,
              color: "bg-indigo-50 text-indigo-700",
            },
            {
              name: "Learner",
              icon: Users,
              color: "bg-amber-50 text-amber-700",
            },
          ].map(({ name, icon: Icon, color }) => (
            <div
              key={name}
              className="rounded-xl border border-slate-100 p-5"
            >
              <div className="flex items-center gap-3">
                <span className={`rounded-xl p-3 ${color}`}>
                  <Icon size={20} />
                </span>

                <h3 className="font-bold text-[#17233F]">
                  {name}
                </h3>
              </div>

              <ul className="mt-4 space-y-3">
                {getRoleAccessDescription(name).map(
                  (description, index) => (
                    <li
                      key={index}
                      className="flex items-start gap-2 text-sm leading-5 text-slate-600"
                    >
                      <CheckCircle2
                        size={16}
                        className="mt-0.5 shrink-0 text-emerald-500"
                      />

                      <span>{description}</span>
                    </li>
                  )
                )}
              </ul>
            </div>
          ))}
        </div>

        <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-800">
          <strong>Access control note:</strong> This overview documents
          intended role responsibilities. Actual API permissions must be
          enforced by ASP.NET Core authorization. Your current database
          does not store individual permissions or role-permission mappings.
        </div>
      </section>
    </DashboardLayout>
  );
}