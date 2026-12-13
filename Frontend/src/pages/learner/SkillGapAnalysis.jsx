import { useCallback, useEffect, useMemo, useState } from "react";

import {
  Target,
  Search,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
  Clock3,
  TrendingUp,
  BriefcaseBusiness,
  ArrowRight,
  BookOpen,
  BarChart3,
} from "lucide-react";

import { Link } from "react-router-dom";
import DashboardLayout from "../../components/DashboardLayout";

const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || "http://localhost:5182"
).replace(/\/+$/, "");

// ==========================================================
// API REQUEST
// ==========================================================

async function apiRequest(url) {
  const token = localStorage.getItem("skillmesh_token");

  if (!token) {
    throw new Error("Your session has expired. Please sign in again.");
  }

  const response = await fetch(`${API_BASE_URL}${url}`, {
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${token}`,
    },
  });

  const text = await response.text();
  let data = null;

  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }

  if (response.status === 401) {
    throw new Error("Your session has expired. Please sign in again.");
  }

  if (response.status === 403) {
    throw new Error("You do not have permission to access this page.");
  }

  if (!response.ok) {
    throw new Error(
      data?.message ||
        data?.Message ||
        data?.title ||
        (typeof data === "string" ? data : "") ||
        `Request failed (${response.status}).`
    );
  }

  return data;
}

// ==========================================================
// HELPER: GET NUMBER OR NULL
// ==========================================================

function getNumberOrNull(value) {
  if (value === null || value === undefined || value === "") {
    return null;
  }

  const number = Number(value);

  return Number.isFinite(number) ? number : null;
}

// ==========================================================
// NORMALIZE SKILL
// ==========================================================

function normalizeSkill(item) {
  const isSkillVerified =
    (item.isSkillVerified ?? item.IsSkillVerified ?? false) === true;

  const requiredLevelNumber = getNumberOrNull(
    item.requiredLevelNumber ?? item.RequiredLevelNumber
  );

  // Only use the current level if the backend marks it as verified.
  const verifiedCurrentLevelNumber = isSkillVerified
    ? getNumberOrNull(
        item.currentLevelNumber ?? item.CurrentLevelNumber
      )
    : null;

  const verifiedCurrentLevelName = isSkillVerified
    ? item.currentLevelName ?? item.CurrentLevelName ?? null
    : null;

  let gap = null;
  let status = "Not assessed";

  if (
    isSkillVerified &&
    verifiedCurrentLevelNumber !== null &&
    requiredLevelNumber !== null
  ) {
    gap = Math.max(0, requiredLevelNumber - verifiedCurrentLevelNumber);

    if (verifiedCurrentLevelNumber < requiredLevelNumber) {
      status = "Needs improvement";
    } else if (verifiedCurrentLevelNumber > requiredLevelNumber) {
      status = "Above requirement";
    } else {
      status = "Meets requirement";
    }
  }

  return {
    skillId: item.skillId ?? item.SkillId,
    skillName: item.skillName ?? item.SkillName ?? "Unnamed skill",
    description: item.description ?? item.Description ?? "",
    isMandatory: item.isMandatory ?? item.IsMandatory ?? false,

    requiredLevelName:
      item.requiredLevelName ??
      item.RequiredLevelName ??
      "Not specified",

    requiredLevelNumber,

    // Never display a self-reported level as a verified level.
    currentLevelName: verifiedCurrentLevelName,
    currentLevelNumber: verifiedCurrentLevelNumber,

    isSkillVerified:
      isSkillVerified && verifiedCurrentLevelNumber !== null,

    gap,
    status,
  };
}

// ==========================================================
// NORMALIZE API RESPONSE
// ==========================================================

function normalizeResponse(data) {
  const skills = data?.skills ?? data?.Skills;

  const normalizedSkills = Array.isArray(skills)
    ? skills.map(normalizeSkill)
    : [];

  // Calculate counts from the normalized, verified skill data.
  // Do not rely on API counts that might include self-reported levels.
  const assessedSkills = normalizedSkills.filter(
    (skill) => skill.isSkillVerified
  ).length;

  const skillsWithGap = normalizedSkills.filter(
    (skill) => skill.status === "Needs improvement"
  ).length;

  const skillsMeetingRequirement = normalizedSkills.filter(
    (skill) =>
      skill.status === "Meets requirement" ||
      skill.status === "Above requirement"
  ).length;

  const notAssessedSkills = normalizedSkills.filter(
    (skill) => skill.status === "Not assessed"
  ).length;

  return {
    hasCareerGoal:
      data?.hasCareerGoal ?? data?.HasCareerGoal ?? false,

    jobRoleId: data?.jobRoleId ?? data?.JobRoleId ?? null,
    jobRoleName: data?.jobRoleName ?? data?.JobRoleName ?? null,

    totalSkills: normalizedSkills.length,
    assessedSkills,
    skillsWithGap,
    skillsMeetingRequirement,
    notAssessedSkills,

    skills: normalizedSkills,
  };
}

// ==========================================================
// STATUS STYLE
// ==========================================================

function getStatusStyle(status) {
  switch (status) {
    case "Needs improvement":
      return {
        icon: AlertTriangle,
        badge: "bg-amber-50 text-amber-700 border-amber-100",
        text: "text-amber-700",
      };

    case "Meets requirement":
      return {
        icon: CheckCircle2,
        badge: "bg-emerald-50 text-emerald-700 border-emerald-100",
        text: "text-emerald-700",
      };

    case "Above requirement":
      return {
        icon: TrendingUp,
        badge: "bg-indigo-50 text-indigo-700 border-indigo-100",
        text: "text-indigo-700",
      };

    default:
      return {
        icon: Clock3,
        badge: "bg-slate-100 text-slate-600 border-slate-200",
        text: "text-slate-500",
      };
  }
}

// ==========================================================
// LEVEL BAR
// ==========================================================

function LevelBar({ level, verified = false }) {
  // This visual scale assumes the project's level numbers are 0–5.
  // If your database uses a different scale, adjust this component.
  const width =
    level === null || level === undefined
      ? 0
      : Math.max(0, Math.min(100, ((level + 1) / 6) * 100));

  return (
    <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-slate-100">
      {level !== null && level !== undefined && (
        <div
          className={`h-full rounded-full ${
            verified ? "bg-[#5540F5]" : "bg-slate-400"
          }`}
          style={{ width: `${width}%` }}
        />
      )}
    </div>
  );
}

// ==========================================================
// SKILL GAP ANALYSIS PAGE
// ==========================================================

export default function SkillGapAnalysis() {
  const [analysis, setAnalysis] = useState(null);
  const [search, setSearch] = useState("");
  const [activeFilter, setActiveFilter] = useState("All");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // ========================================================
  // LOAD SKILL GAP ANALYSIS
  // ========================================================

  const loadSkillGapAnalysis = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const data = await apiRequest("/api/SkillGapAnalysis/my-gap");
      setAnalysis(normalizeResponse(data));
    } catch (err) {
      setAnalysis(null);
      setError(err.message || "Unable to load skill gap analysis.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSkillGapAnalysis();
  }, [loadSkillGapAnalysis]);

  // ========================================================
  // FILTER SKILLS
  // ========================================================

  const filteredSkills = useMemo(() => {
    if (!analysis) return [];

    const searchText = search.trim().toLowerCase();

    return analysis.skills.filter((skill) => {
      const matchesSearch = [
        skill.skillName,
        skill.description,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(searchText);

      let matchesFilter = true;

      if (activeFilter === "Needs improvement") {
        matchesFilter = skill.status === "Needs improvement";
      } else if (activeFilter === "Meets requirement") {
        matchesFilter =
          skill.status === "Meets requirement" ||
          skill.status === "Above requirement";
      } else if (activeFilter === "Not assessed") {
        matchesFilter = skill.status === "Not assessed";
      }

      return matchesSearch && matchesFilter;
    });
  }, [analysis, search, activeFilter]);

  // ========================================================
  // FILTER COUNTS
  // ========================================================

  const filterOptions = useMemo(() => {
    if (!analysis) return [];

    return [
      { label: "All", count: analysis.totalSkills },
      { label: "Needs improvement", count: analysis.skillsWithGap },
      {
        label: "Meets requirement",
        count: analysis.skillsMeetingRequirement,
      },
      { label: "Not assessed", count: analysis.notAssessedSkills },
    ];
  }, [analysis]);

  // ========================================================
  // RENDER
  // ========================================================

  return (
    <DashboardLayout role="Learner" title="Skill Gap Analysis">
      <div className="space-y-7 pb-8">
        {/* PAGE HEADER */}

        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <p className="text-sm font-medium text-slate-500">
              Learner Workspace
            </p>

            <h1 className="mt-2 text-3xl font-bold text-[#17233F]">
              Skill Gap Analysis
            </h1>

            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">
              Compare your verified skill levels with the proficiency levels
              required for your selected career goal.
            </p>
          </div>

          <button
            type="button"
            onClick={loadSkillGapAnalysis}
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
          >
            <RefreshCw
              size={16}
              className={loading ? "animate-spin" : ""}
            />
            Refresh
          </button>
        </div>

        {/* ERROR MESSAGE */}

        {error && (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700"
          >
            <AlertCircle size={18} className="mt-0.5 shrink-0" />

            <div className="flex-1">
              <p>{error}</p>

              <button
                type="button"
                onClick={loadSkillGapAnalysis}
                className="mt-2 font-semibold underline"
              >
                Try again
              </button>
            </div>
          </div>
        )}

        {/* LOADING */}

        {loading ? (
          <div className="flex min-h-72 items-center justify-center gap-3 rounded-2xl border border-slate-200 bg-white text-sm text-slate-500">
            <RefreshCw
              size={20}
              className="animate-spin text-[#5540F5]"
            />
            Loading your skill gap analysis...
          </div>
        ) : analysis && !analysis.hasCareerGoal ? (
          /* NO CAREER GOAL */

          <section className="rounded-2xl border border-slate-200 bg-white p-10 text-center shadow-sm">
            <BriefcaseBusiness
              size={32}
              className="mx-auto text-[#5540F5]"
            />

            <h2 className="mt-5 text-xl font-bold text-[#17233F]">
              Select your career goal first
            </h2>

            <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-500">
              SkillMesh needs your target job role to identify the required
              skills and calculate your skill gaps.
            </p>

            <Link
              to="/learner/career-goals"
              className="mt-6 inline-flex items-center gap-2 rounded-xl bg-[#5540F5] px-5 py-3 text-sm font-semibold text-white hover:bg-[#4430DF]"
            >
              Choose Career Goal
              <ArrowRight size={16} />
            </Link>
          </section>
        ) : analysis ? (
          <>
            {/* CAREER TARGET AND SUMMARY */}

            <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="bg-gradient-to-r from-[#111D3A] to-[#293B60] p-6 text-white sm:p-7">
                <p className="text-xs font-semibold uppercase tracking-wider text-indigo-200">
                  Your selected career target
                </p>

                <h2 className="mt-2 text-2xl font-bold">
                  {analysis.jobRoleName || "Selected job role"}
                </h2>

                <p className="mt-2 text-sm text-slate-300">
                  Required skills are based on this job role.
                </p>
              </div>

              <div className="grid grid-cols-2 divide-x divide-slate-100 sm:grid-cols-4">
                {[
                  ["Total skills", analysis.totalSkills, "text-[#17233F]"],
                  ["Verified", analysis.assessedSkills, "text-[#17233F]"],
                  [
                    "Need improvement",
                    analysis.skillsWithGap,
                    "text-amber-600",
                  ],
                  [
                    "Not assessed",
                    analysis.notAssessedSkills,
                    "text-slate-500",
                  ],
                ].map(([label, value, color]) => (
                  <div key={label} className="p-5">
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                      {label}
                    </p>

                    <p className={`mt-2 text-2xl font-bold ${color}`}>
                      {value}
                    </p>
                  </div>
                ))}
              </div>
            </section>

            {/* NO SKILLS MAPPED */}

            {analysis.skills.length === 0 ? (
              <section className="rounded-2xl border border-amber-200 bg-amber-50 p-6">
                <h2 className="font-bold text-amber-900">
                  No skills are mapped to this career role
                </h2>

                <p className="mt-2 text-sm leading-6 text-amber-800">
                  Your career goal is saved, but no active skills were found in
                  the JobRoleSkills mapping for this job role. The administrator
                  needs to configure the required skills and levels for this
                  role.
                </p>
              </section>
            ) : (
              <>
                {/* EXPLANATION */}

                <section className="flex items-start gap-3 rounded-xl border border-indigo-100 bg-indigo-50/70 p-4">
                  <ShieldCheck
                    size={20}
                    className="mt-0.5 shrink-0 text-[#5540F5]"
                  />

                  <div>
                    <h3 className="text-sm font-semibold text-[#17233F]">
                      How your skill levels are calculated
                    </h3>

                    <p className="mt-1 text-sm leading-6 text-slate-600">
                      Only levels verified through a successful assessment are
                      used in this analysis. If you have not successfully
                      completed an assessment for a skill, it is marked as
                      Not assessed. Self-reported levels are not used to
                      calculate your skill gap.
                    </p>
                  </div>
                </section>

                {/* SKILL COMPARISON */}

                <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                  <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
                    <div>
                      <h2 className="text-lg font-bold text-[#17233F]">
                        Your skill comparison
                      </h2>

                      <p className="mt-1 text-sm text-slate-500">
                        Compare your verified level with the proficiency
                        required for your role.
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
                        placeholder="Search skills..."
                        className="w-full rounded-xl border border-slate-200 py-2.5 pl-10 pr-4 text-sm outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
                      />
                    </div>
                  </div>

                  {/* FILTER BUTTONS */}

                  <div className="mt-5 flex flex-wrap gap-2">
                    {filterOptions.map((filter) => (
                      <button
                        key={filter.label}
                        type="button"
                        onClick={() => setActiveFilter(filter.label)}
                        className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold ${
                          activeFilter === filter.label
                            ? "border-[#5540F5] bg-indigo-50 text-[#5540F5]"
                            : "border-slate-200 bg-white text-slate-500 hover:border-indigo-200"
                        }`}
                      >
                        {filter.label}

                        <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px]">
                          {filter.count}
                        </span>
                      </button>
                    ))}
                  </div>

                  {/* EMPTY FILTER RESULT */}

                  {filteredSkills.length === 0 ? (
                    <div className="mt-6 rounded-xl border border-dashed border-slate-300 p-9 text-center">
                      <Search
                        size={28}
                        className="mx-auto text-slate-400"
                      />

                      <p className="mt-3 text-sm font-semibold text-slate-600">
                        No skills found
                      </p>

                      <p className="mt-1 text-xs text-slate-400">
                        Try changing your search or filter.
                      </p>
                    </div>
                  ) : (
                    /* SKILL CARDS */

                    <div className="mt-6 space-y-4">
                      {filteredSkills.map((skill) => {
                        const style = getStatusStyle(skill.status);
                        const StatusIcon = style.icon;

                        const current = skill.currentLevelNumber;
                        const required = skill.requiredLevelNumber;

                        return (
                          <article
                            key={skill.skillId}
                            className="rounded-xl border border-slate-200 p-5 transition hover:border-indigo-200 hover:shadow-sm"
                          >
                            {/* SKILL NAME AND STATUS */}

                            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                              <div className="flex min-w-0 items-start gap-3">
                                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-[#5540F5]">
                                  <Target size={19} />
                                </div>

                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <h3 className="font-bold text-[#17233F]">
                                      {skill.skillName}
                                    </h3>

                                    {skill.isMandatory && (
                                      <span className="rounded-full bg-rose-50 px-2.5 py-1 text-[10px] font-bold uppercase text-rose-600">
                                        Mandatory
                                      </span>
                                    )}
                                  </div>

                                  <p className="mt-1 text-sm text-slate-500">
                                    {skill.description ||
                                      "Required skill for your target role."}
                                  </p>
                                </div>
                              </div>

                              <span
                                className={`inline-flex w-fit items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold ${style.badge}`}
                              >
                                <StatusIcon size={14} />
                                {skill.status}
                              </span>
                            </div>

                            {/* CURRENT AND REQUIRED LEVELS */}

                            <div className="mt-6 grid gap-5 md:grid-cols-2">
                              {/* VERIFIED CURRENT LEVEL */}

                              <div>
                                <div className="flex items-center justify-between gap-2">
                                  <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                                    Your current level
                                  </p>

                                  {skill.isSkillVerified && (
                                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700">
                                      <ShieldCheck size={13} />
                                      Verified
                                    </span>
                                  )}
                                </div>

                                <p className="mt-2 text-lg font-bold text-[#17233F]">
                                  {skill.isSkillVerified
                                    ? skill.currentLevelName ||
                                      `Level ${current}`
                                    : "Not assessed"}
                                </p>

                                <LevelBar
                                  level={current}
                                  verified={skill.isSkillVerified}
                                />

                                <p className="mt-2 text-xs text-slate-400">
                                  {skill.isSkillVerified
                                    ? `Verified level: ${current} of 5`
                                    : "Complete a successful skill assessment to verify your level."}
                                </p>
                              </div>

                              {/* REQUIRED LEVEL */}

                              <div>
                                <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                                  Required level
                                </p>

                                <p className="mt-2 text-lg font-bold text-[#17233F]">
                                  {skill.requiredLevelName}
                                </p>

                                <LevelBar
                                  level={required}
                                  verified={false}
                                />

                                <p className="mt-2 text-xs text-slate-400">
                                  {required === null
                                    ? "Required level not configured"
                                    : `Required level: ${required} of 5`}
                                </p>
                              </div>
                            </div>

                            {/* SKILL GAP */}

                            <div className="mt-5 flex flex-col justify-between gap-2 rounded-xl bg-slate-50 px-4 py-3 sm:flex-row sm:items-center">
                              <p className="text-xs font-semibold text-slate-500">
                                Skill gap
                              </p>

                              <p className={`text-sm font-bold ${style.text}`}>
                                {!skill.isSkillVerified
                                  ? "Complete an assessment first"
                                  : skill.gap === null
                                    ? "Required level not configured"
                                    : skill.status === "Needs improvement"
                                      ? `${skill.gap} level(s) to improve`
                                      : skill.status === "Above requirement"
                                        ? "Above required level"
                                        : "Requirement achieved"}
                              </p>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  )}
                </section>
              </>
            )}

            {/* NEXT ACTION */}

            <section className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:flex-row sm:items-center">
              <div className="flex items-start gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-[#5540F5]">
                  <BookOpen size={20} />
                </div>

                <div>
                  <h3 className="font-bold text-[#17233F]">
                    Verify and improve your skills
                  </h3>

                  <p className="mt-1 text-sm text-slate-500">
                    Take skill assessments to verify your current proficiency
                    and identify areas that need improvement.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-3">
                <Link
                  to="/learner/assessments"
                  className="inline-flex items-center gap-2 rounded-xl bg-[#5540F5] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#4430DF]"
                >
                  Take Assessment
                  <ArrowRight size={15} />
                </Link>

                <button
                  type="button"
                  onClick={loadSkillGapAnalysis}
                  disabled={loading}
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-60"
                >
                  <BarChart3 size={15} />
                  Recheck Analysis
                </button>
              </div>
            </section>
          </>
        ) : null}
      </div>
    </DashboardLayout>
  );
}