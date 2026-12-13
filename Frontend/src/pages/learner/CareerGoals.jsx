import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";

import {
  BriefcaseBusiness,
  Search,
  Target,
  CheckCircle2,
  Save,
  RefreshCw,
  AlertCircle,
  ArrowRight,
  AlertTriangle,
  X,
  ShieldCheck,
  Sparkles,
  ChevronRight,
  RotateCcw,
  Check,
  BarChart3,
} from "lucide-react";

import DashboardLayout from "../../components/DashboardLayout";

const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || "http://localhost:5182"
).replace(/\/+$/, "");

const SKILL_GAP_ROUTE = "/learner/skill-gap-analysis";

// ==========================================================
// API REQUEST
// ==========================================================

async function apiRequest(url, options = {}) {
  const token = localStorage.getItem("skillmesh_token");

  if (!token) {
    throw new Error("Your login session was not found. Please sign in again.");
  }

  const response = await fetch(`${API_BASE_URL}${url}`, {
    ...options,
    headers: {
      Accept: "application/json",
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      Authorization: `Bearer ${token}`,
      ...options.headers,
    },
  });

  const responseText = await response.text();
  let data = null;

  try {
    data = responseText ? JSON.parse(responseText) : null;
  } catch {
    data = responseText;
  }

  if (response.status === 401) {
    throw new Error(
      "Your session has expired or is invalid. Please sign in again."
    );
  }

  if (response.status === 403) {
    throw new Error("You do not have permission to perform this action.");
  }

  if (!response.ok) {
    throw new Error(
      data?.message ||
        data?.Message ||
        data?.title ||
        (typeof data === "string" ? data : "") ||
        `Request failed with status ${response.status}.`
    );
  }

  return data;
}

// ==========================================================
// NORMALIZE JOB ROLE
// ==========================================================

function normalizeJobRole(item) {
  return {
    jobRoleId: item.jobRoleId ?? item.JobRoleId,
    jobRoleName: item.jobRoleName ?? item.JobRoleName ?? "",
    description: item.description ?? item.Description ?? "",
    isActive: item.isActive ?? item.IsActive ?? true,
  };
}

// ==========================================================
// NORMALIZE CAREER GOAL
// ==========================================================

function normalizeCareerGoal(item) {
  if (!item) return null;

  return {
    learnerId: item.learnerId ?? item.LearnerId ?? null,
    jobRoleId: item.jobRoleId ?? item.JobRoleId,
    jobRoleName: item.jobRoleName ?? item.JobRoleName ?? "",
    description: item.description ?? item.Description ?? "",
    createdAt: item.createdAt ?? item.CreatedAt ?? null,
  };
}

// ==========================================================
// CAREER GOALS PAGE
// ==========================================================

export default function CareerGoals() {
  const [jobRoles, setJobRoles] = useState([]);
  const [currentGoal, setCurrentGoal] = useState(null);
  const [selectedJobRoleId, setSelectedJobRoleId] = useState("");
  const [search, setSearch] = useState("");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [showConfirmModal, setShowConfirmModal] = useState(false);

  // ========================================================
  // LOAD CAREER GOAL DATA
  // ========================================================

  const loadCareerGoalData = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const [rolesData, goalData] = await Promise.all([
        apiRequest("/api/LearnerCareerGoal/job-roles"),
        apiRequest("/api/LearnerCareerGoal"),
      ]);

      const roles = Array.isArray(rolesData)
        ? rolesData
            .map(normalizeJobRole)
            .filter((role) => role.isActive !== false)
        : [];

      const goal = normalizeCareerGoal(goalData);

      setJobRoles(roles);
      setCurrentGoal(goal);

      setSelectedJobRoleId(
        goal?.jobRoleId != null ? String(goal.jobRoleId) : ""
      );
    } catch (err) {
      setError(err.message || "Unable to load career goal information.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCareerGoalData();
  }, [loadCareerGoalData]);

  // ========================================================
  // AUTO HIDE SUCCESS MESSAGE
  // ========================================================

  useEffect(() => {
    if (!success) return;

    const timer = window.setTimeout(() => {
      setSuccess("");
    }, 6000);

    return () => window.clearTimeout(timer);
  }, [success]);

  // ========================================================
  // SELECTED JOB ROLE
  // ========================================================

  const selectedRole = useMemo(() => {
    return (
      jobRoles.find(
        (role) => String(role.jobRoleId) === String(selectedJobRoleId)
      ) || null
    );
  }, [jobRoles, selectedJobRoleId]);

  // ========================================================
  // UNSAVED CHANGE CHECK
  // ========================================================

  const hasUnsavedChange =
    selectedJobRoleId !== "" &&
    String(currentGoal?.jobRoleId ?? "") !== String(selectedJobRoleId);

  // ========================================================
  // SEARCH JOB ROLES
  // ========================================================

  const filteredJobRoles = useMemo(() => {
    const searchText = search.trim().toLowerCase();

    return jobRoles.filter((role) => {
      const text = [role.jobRoleName, role.description]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      return text.includes(searchText);
    });
  }, [jobRoles, search]);

  // ========================================================
  // SELECT JOB ROLE
  // ========================================================

  function handleRoleSelection(jobRoleId) {
    if (saving) return;

    setSelectedJobRoleId(String(jobRoleId));
    setError("");
    setSuccess("");
  }

  // ========================================================
  // OPEN CONFIRMATION
  // ========================================================

  function handleSaveClick() {
    setError("");
    setSuccess("");

    if (!selectedJobRoleId) {
      setError("Please select a target job role.");
      return;
    }

    if (!selectedRole) {
      setError("The selected job role is no longer available.");
      return;
    }

    if (!hasUnsavedChange) return;

    if (currentGoal) {
      setShowConfirmModal(true);
      return;
    }

    saveCareerGoal();
  }

  // ========================================================
  // SAVE / UPDATE CAREER GOAL
  // ========================================================

  async function saveCareerGoal() {
    if (!selectedRole || saving) return;

    setSaving(true);
    setError("");
    setSuccess("");
    setShowConfirmModal(false);

    const isUpdating = Boolean(currentGoal);

    try {
      await apiRequest("/api/LearnerCareerGoal", {
        method: "PUT",
        body: JSON.stringify({
          jobRoleId: Number(selectedJobRoleId),
        }),
      });

      const updatedGoal = {
        learnerId: currentGoal?.learnerId ?? null,
        jobRoleId: selectedRole.jobRoleId,
        jobRoleName: selectedRole.jobRoleName,
        description: selectedRole.description,
        createdAt: currentGoal?.createdAt ?? null,
      };

      setCurrentGoal(updatedGoal);
      setSelectedJobRoleId(String(selectedRole.jobRoleId));

      setSuccess(
        isUpdating
          ? "Your career goal has been updated successfully. Your skill gap analysis can now be viewed for the selected role."
          : "Your career goal has been saved successfully. You can now view the skills required for this role."
      );
    } catch (err) {
      setError(err.message || "Unable to save your career goal.");
    } finally {
      setSaving(false);
    }
  }

  // ========================================================
  // CANCEL SELECTION
  // ========================================================

  function handleCancelSelection() {
    setSelectedJobRoleId(
      currentGoal?.jobRoleId != null ? String(currentGoal.jobRoleId) : ""
    );

    setError("");
    setSuccess("");
  }

  // ========================================================
  // RENDER
  // ========================================================

  return (
    <DashboardLayout role="Learner">
      <div className="space-y-7 pb-8">
        {/* PAGE HEADER */}

        <section className="relative overflow-hidden rounded-2xl bg-[#111D3A] px-6 py-8 text-white shadow-lg sm:px-9">
          <div className="pointer-events-none absolute -right-12 -top-20 h-64 w-64 rounded-full bg-[#5540F5]/20 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-28 right-40 h-52 w-52 rounded-full bg-indigo-400/10 blur-3xl" />

          <div className="relative flex flex-col justify-between gap-6 sm:flex-row sm:items-center">
            <div className="max-w-2xl">
              <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-semibold text-indigo-100">
                <Target size={14} />
                LEARNER WORKSPACE
              </div>

              <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
                Build Your Career Direction
              </h1>

              <p className="mt-3 max-w-xl text-sm leading-6 text-slate-300">
                Choose your target job role and let SkillMesh identify the
                skills and proficiency levels required to move towards your
                career goal.
              </p>

              <div className="mt-6 flex flex-wrap items-center gap-3 text-xs text-slate-300">
                <span className="inline-flex items-center gap-2">
                  <CheckCircle2 size={15} className="text-emerald-400" />
                  One active career goal
                </span>

                <span className="hidden text-slate-500 sm:inline">•</span>

                <span className="inline-flex items-center gap-2">
                  <Sparkles size={15} className="text-indigo-300" />
                  Personalized skill analysis
                </span>
              </div>
            </div>

            <div className="hidden h-28 w-28 shrink-0 items-center justify-center rounded-3xl border border-white/10 bg-white/10 text-indigo-200 sm:flex">
              <BriefcaseBusiness size={52} strokeWidth={1.4} />
            </div>
          </div>
        </section>

        {/* SUCCESS MESSAGE */}

        {success && (
          <div
            role="status"
            className="flex flex-col gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 shadow-sm sm:flex-row sm:items-center"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
              <CheckCircle2 size={19} />
            </div>

            <div className="min-w-0 flex-1">
              <p className="font-semibold text-emerald-800">
                Changes saved successfully
              </p>
              <p className="mt-1 text-sm text-emerald-700">{success}</p>
            </div>

            <Link
              to={SKILL_GAP_ROUTE}
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-[#5540F5] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#4430DF]"
            >
              View Skill Gap Analysis
              <ArrowRight size={15} />
            </Link>

            <button
              type="button"
              onClick={() => setSuccess("")}
              aria-label="Dismiss success message"
              className="absolute right-4 top-4 rounded-lg p-1 text-emerald-700 transition hover:bg-emerald-100 sm:static"
            >
              <X size={17} />
            </button>
          </div>
        )}

        {/* ERROR MESSAGE */}

        {error && (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 shadow-sm"
          >
            <AlertCircle size={20} className="mt-0.5 shrink-0 text-rose-600" />

            <div className="flex-1">
              <p className="font-semibold text-rose-800">
                Something went wrong
              </p>
              <p className="mt-1 text-sm text-rose-700">{error}</p>
            </div>

            <button
              type="button"
              onClick={() => setError("")}
              aria-label="Dismiss error message"
              className="rounded-lg p-1 text-rose-600 hover:bg-rose-100"
            >
              <X size={17} />
            </button>
          </div>
        )}

        {/* CURRENT GOAL SUMMARY */}

        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-col gap-4 border-b border-slate-100 px-6 py-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Career overview
              </p>
              <h2 className="mt-1 text-lg font-bold text-[#17233F]">
                Your Active Career Goal
              </h2>
            </div>

            <span className="inline-flex w-fit items-center gap-2 rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              {currentGoal ? "Active goal" : "Not selected"}
            </span>
          </div>

          <div className="p-6">
            {loading ? (
              <div className="flex items-center gap-3 py-5 text-sm text-slate-500">
                <RefreshCw size={19} className="animate-spin" />
                Loading your career goal...
              </div>
            ) : currentGoal ? (
              <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
                <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-indigo-50 text-[#5540F5]">
                  <BriefcaseBusiness size={30} />
                </div>

                <div className="min-w-0 flex-1">
                  <h3 className="text-xl font-bold text-[#17233F]">
                    {currentGoal.jobRoleName}
                  </h3>

                  <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">
                    {currentGoal.description ||
                      "This is your currently selected career target."}
                  </p>

                  <div className="mt-3 flex flex-wrap items-center gap-2 text-xs font-medium text-slate-500">
                    <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1.5">
                      <ShieldCheck size={14} className="text-emerald-600" />
                      Saved career goal
                    </span>

                    <span className="rounded-lg bg-slate-100 px-2.5 py-1.5">
                      Role ID: {currentGoal.jobRoleId}
                    </span>
                  </div>

                  <Link
                    to={SKILL_GAP_ROUTE}
                    className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#5540F5] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#4430DF]"
                  >
                    <BarChart3 size={15} />
                    View Skill Gap Analysis
                    <ArrowRight size={15} />
                  </Link>
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center py-7 text-center">
                <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-indigo-50 text-[#5540F5]">
                  <Target size={30} />
                </div>

                <h3 className="mt-4 text-lg font-bold text-[#17233F]">
                  Start with a career goal
                </h3>

                <p className="mt-2 max-w-md text-sm leading-6 text-slate-500">
                  You have not selected a target job role yet. Choose one below
                  to start your personalized skill journey.
                </p>
              </div>
            )}
          </div>
        </section>

        {/* CHANGE NOTICE */}

        {hasUnsavedChange && (
          <div className="flex flex-col gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 sm:flex-row sm:items-center">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
              <AlertTriangle size={20} />
            </div>

            <div className="flex-1">
              <p className="font-semibold text-amber-900">
                You have selected a different career goal
              </p>
              <p className="mt-1 text-sm leading-5 text-amber-800">
                Your current goal remains active until you confirm and save
                this change.
              </p>
            </div>

            <button
              type="button"
              onClick={handleCancelSelection}
              disabled={saving}
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg border border-amber-300 bg-white px-3 py-2 text-xs font-semibold text-amber-800 transition hover:bg-amber-100 disabled:opacity-50"
            >
              <RotateCcw size={14} />
              Undo selection
            </button>
          </div>
        )}

        {/* JOB ROLE SELECTION */}

        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-100 px-6 py-5">
            <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
              <div>
                <div className="flex items-center gap-2">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-[#5540F5]">
                    <Target size={19} />
                  </div>
                  <h2 className="text-lg font-bold text-[#17233F]">
                    Choose Your Target Role
                  </h2>
                </div>

                <p className="mt-2 text-sm text-slate-500">
                  Select the job role you want to work towards.
                </p>
              </div>

              <div className="relative w-full lg:max-w-xs">
                <Search
                  size={17}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                />

                <input
                  type="text"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search job roles..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-sm text-[#17233F] outline-none transition placeholder:text-slate-400 focus:border-[#5540F5] focus:bg-white focus:ring-2 focus:ring-indigo-100"
                />
              </div>
            </div>

            {!loading && (
              <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                <span className="rounded-lg bg-slate-100 px-2.5 py-1.5 font-medium">
                  {jobRoles.length} available roles
                </span>

                {selectedRole && (
                  <span className="rounded-lg bg-indigo-50 px-2.5 py-1.5 font-semibold text-[#5540F5]">
                    Selected: {selectedRole.jobRoleName}
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="p-6">
            {loading ? (
              <div className="flex min-h-48 items-center justify-center gap-3 text-sm text-slate-500">
                <RefreshCw size={20} className="animate-spin" />
                Loading available job roles...
              </div>
            ) : jobRoles.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 px-5 py-12 text-center">
                <BriefcaseBusiness
                  size={34}
                  className="mx-auto text-slate-400"
                />
                <h3 className="mt-3 font-semibold text-[#17233F]">
                  No active job roles available
                </h3>
                <p className="mt-2 text-sm text-slate-500">
                  Please contact your administrator to add active job roles.
                </p>
              </div>
            ) : filteredJobRoles.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 px-5 py-12 text-center">
                <Search size={32} className="mx-auto text-slate-400" />
                <h3 className="mt-3 font-semibold text-[#17233F]">
                  No matching job roles
                </h3>
                <p className="mt-2 text-sm text-slate-500">
                  Try another search term.
                </p>
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {filteredJobRoles.map((role) => {
                  const selected =
                    String(selectedJobRoleId) === String(role.jobRoleId);

                  const currentlySaved =
                    String(currentGoal?.jobRoleId ?? "") ===
                    String(role.jobRoleId);

                  return (
                    <button
                      key={role.jobRoleId}
                      type="button"
                      aria-pressed={selected}
                      disabled={saving}
                      onClick={() => handleRoleSelection(role.jobRoleId)}
                      className={`group relative flex min-h-48 flex-col rounded-2xl border p-5 text-left transition duration-200 disabled:cursor-not-allowed disabled:opacity-60 ${
                        selected
                          ? "border-[#5540F5] bg-indigo-50/70 shadow-md shadow-indigo-100 ring-2 ring-indigo-100"
                          : "border-slate-200 bg-white hover:-translate-y-0.5 hover:border-indigo-300 hover:shadow-md"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div
                          className={`flex h-11 w-11 items-center justify-center rounded-xl transition ${
                            selected
                              ? "bg-[#5540F5] text-white"
                              : "bg-indigo-50 text-[#5540F5] group-hover:bg-indigo-100"
                          }`}
                        >
                          <BriefcaseBusiness size={21} />
                        </div>

                        {selected ? (
                          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#5540F5] text-white shadow-sm">
                            <Check size={16} />
                          </span>
                        ) : (
                          <span className="flex h-7 w-7 items-center justify-center rounded-full border border-slate-200 text-slate-300 transition group-hover:border-indigo-300 group-hover:text-[#5540F5]">
                            <ChevronRight size={16} />
                          </span>
                        )}
                      </div>

                      <h3 className="mt-5 text-base font-bold text-[#17233F]">
                        {role.jobRoleName}
                      </h3>

                      <p className="mt-2 line-clamp-3 text-xs leading-5 text-slate-500">
                        {role.description ||
                          "No description available for this job role."}
                      </p>

                      <div className="mt-auto pt-4">
                        {currentlySaved ? (
                          <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-700">
                            <CheckCircle2 size={14} />
                            Current saved goal
                          </span>
                        ) : selected ? (
                          <span className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-100 px-2.5 py-1.5 text-xs font-semibold text-[#5540F5]">
                            <Target size={14} />
                            Selected role
                          </span>
                        ) : (
                          <span className="text-xs font-medium text-slate-400">
                            Select this role
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* SAVE ACTION AREA */}

          <div className="flex flex-col gap-4 border-t border-slate-100 bg-slate-50/70 px-6 py-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-[#5540F5] shadow-sm">
                <ShieldCheck size={18} />
              </div>

              <div>
                <p className="text-sm font-semibold text-[#17233F]">
                  {hasUnsavedChange
                    ? "Ready to update your goal?"
                    : currentGoal
                      ? "Your career goal is up to date"
                      : "Select a role to continue"}
                </p>

                <p className="mt-1 text-xs leading-5 text-slate-500">
                  {hasUnsavedChange
                    ? "Save your selection to make it your active career goal."
                    : "Only one career goal can be active at a time."}
                </p>
              </div>
            </div>

            <div className="flex flex-col-reverse gap-3 sm:flex-row">
              {hasUnsavedChange && (
                <button
                  type="button"
                  onClick={handleCancelSelection}
                  disabled={saving}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 disabled:opacity-50"
                >
                  <RotateCcw size={16} />
                  Cancel
                </button>
              )}

              <button
                type="button"
                onClick={handleSaveClick}
                disabled={
                  loading || saving || !selectedRole || !hasUnsavedChange
                }
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#5540F5] px-6 py-3 text-sm font-semibold text-white shadow-md shadow-indigo-200 transition hover:bg-[#4430DF] disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none"
              >
                {saving ? (
                  <>
                    <RefreshCw size={16} className="animate-spin" />
                    Saving...
                  </>
                ) : (
                  <>
                    <Save size={16} />
                    {currentGoal ? "Update Career Goal" : "Save Career Goal"}
                    <ArrowRight size={16} />
                  </>
                )}
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* =====================================================
          CAREER GOAL CONFIRMATION MODAL
      ===================================================== */}

      {showConfirmModal && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-[#111D3A]/65 p-3 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !saving) {
              setShowConfirmModal(false);
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="career-goal-confirm-title"
            className="w-full max-w-md overflow-hidden rounded-xl bg-white shadow-2xl"
          >
            <div className="relative overflow-hidden bg-[#111D3A] px-5 py-4 text-white">
              <div className="pointer-events-none absolute -right-8 -top-12 h-28 w-28 rounded-full bg-[#5540F5]/30 blur-2xl" />

              <div className="relative flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-white/10 text-indigo-200">
                    <Target size={21} />
                  </div>

                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-indigo-200">
                      Career goal update
                    </p>

                    <h2
                      id="career-goal-confirm-title"
                      className="mt-0.5 text-lg font-bold"
                    >
                      Confirm new goal
                    </h2>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setShowConfirmModal(false)}
                  disabled={saving}
                  aria-label="Close confirmation"
                  className="rounded-lg p-1.5 text-slate-300 transition hover:bg-white/10 hover:text-white disabled:opacity-50"
                >
                  <X size={17} />
                </button>
              </div>
            </div>

            <div className="space-y-3.5 p-5">
              <p className="text-xs leading-5 text-slate-600">
                You are changing your active career goal. Please review the
                selected roles before confirming.
              </p>

              {/* CURRENT GOAL */}

              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Current career goal
                </p>

                <div className="mt-1.5 flex items-center gap-2.5">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-slate-500 shadow-sm">
                    <BriefcaseBusiness size={17} />
                  </div>

                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[#17233F]">
                      {currentGoal?.jobRoleName}
                    </p>
                    <p className="text-[10px] text-slate-400">
                      Current active role
                    </p>
                  </div>
                </div>
              </div>

              {/* NEW GOAL */}

              <div className="rounded-lg border border-indigo-200 bg-indigo-50/70 px-3 py-2.5">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-[#5540F5]">
                  New career goal
                </p>

                <div className="mt-1.5 flex items-center gap-2.5">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-[#5540F5] shadow-sm">
                    <BriefcaseBusiness size={17} />
                  </div>

                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[#17233F]">
                      {selectedRole?.jobRoleName}
                    </p>
                    <p className="text-[10px] text-slate-500">
                      New selected role
                    </p>
                  </div>
                </div>
              </div>

              {/* IMPORTANT NOTICE */}

              <div className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5">
                <AlertTriangle
                  size={17}
                  className="mt-0.5 shrink-0 text-amber-700"
                />

                <div>
                  <p className="text-xs font-semibold text-amber-900">
                    Skill analysis will change
                  </p>
                  <p className="mt-0.5 text-[11px] leading-4 text-amber-800">
                    The required skills and gap analysis will be based on the
                    new career goal. Assessment history and completed learning
                    progress should remain stored separately by the backend.
                    This page does not verify or modify those records.
                  </p>
                </div>
              </div>

              <p className="text-center text-[10px] text-slate-400">
                The change takes effect only after confirmation.
              </p>
            </div>

            <div className="flex flex-col-reverse gap-2 border-t border-slate-100 bg-slate-50 px-5 py-3.5 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setShowConfirmModal(false)}
                disabled={saving}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 disabled:opacity-50"
              >
                <X size={14} />
                Cancel
              </button>

              <button
                type="button"
                onClick={saveCareerGoal}
                disabled={saving}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#5540F5] px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-[#4430DF] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {saving ? (
                  <>
                    <RefreshCw size={14} className="animate-spin" />
                    Updating...
                  </>
                ) : (
                  <>
                    <CheckCircle2 size={15} />
                    Confirm & Update
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}