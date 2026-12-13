import { Link } from "react-router-dom";

import { useEffect, useMemo, useState } from "react";

import {
  Brain,
  Search,
  Save,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  ShieldCheck,
  Target,
  BookOpen,
  AlertTriangle,
} from "lucide-react";

import DashboardLayout from "../../components/DashboardLayout";

const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || "http://localhost:5182"
).replace(/\/+$/, "");

// ==========================================================
// API REQUEST
// ==========================================================

async function apiRequest(url, options = {}) {
  const token = localStorage.getItem("skillmesh_token");

  const response = await fetch(`${API_BASE_URL}${url}`, {
    ...options,
    headers: {
      Accept: "application/json",
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });

  if (response.status === 401) {
    throw new Error("Your session may have expired. Please sign in again.");
  }

  if (response.status === 403) {
    throw new Error("You do not have permission to access this page.");
  }

  const responseText = await response.text();

  let data = null;

  try {
    data = responseText ? JSON.parse(responseText) : null;
  } catch {
    data = responseText;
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
// NORMALIZE SKILL
// ==========================================================

function normalizeSkill(item) {
  return {
    skillId: item.skillId ?? item.SkillId,

    skillName:
      item.skillName ?? item.SkillName ?? "",

    description:
      item.description ?? item.Description ?? "",

    requiredSkillLevelId:
      item.requiredSkillLevelId ??
      item.RequiredSkillLevelId ??
      null,

    requiredLevelName:
      item.requiredLevelName ??
      item.RequiredLevelName ??
      "Not specified",

    requiredLevelNumber:
      item.requiredLevelNumber ??
      item.RequiredLevelNumber ??
      null,

    selfReportedSkillLevelId:
      item.selfReportedSkillLevelId ??
      item.SelfReportedSkillLevelId ??
      null,

    selfReportedLevelName:
      item.selfReportedLevelName ??
      item.SelfReportedLevelName ??
      null,

    currentSkillLevelId:
      item.currentSkillLevelId ??
      item.CurrentSkillLevelId ??
      null,

    currentLevelName:
      item.currentLevelName ??
      item.CurrentLevelName ??
      null,

    isSkillVerified:
      item.isSkillVerified ??
      item.IsSkillVerified ??
      false,
  };
}

// ==========================================================
// NORMALIZE SKILL LEVEL
// ==========================================================

function normalizeLevel(item) {
  return {
    skillLevelId:
      item.skillLevelId ?? item.SkillLevelId,

    levelNumber:
      item.levelNumber ?? item.LevelNumber,

    levelName:
      item.levelName ?? item.LevelName ?? "",

    description:
      item.description ?? item.Description ?? "",
  };
}

// ==========================================================
// MY SKILLS PAGE
// ==========================================================

function VerifiedStatus() {
  const [skills, setSkills] = useState([]);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    apiRequest("/api/SkillGapAnalysis/my-gap")
      .then((d) => setSkills(d?.skills ?? []))
      .catch(() => setFailed(true));
  }, []);
  if (failed) return <p className="text-sm text-rose-700">Unable to load verified levels.</p>;
  return (
    <section className="space-y-2 rounded-2xl border border-slate-200 bg-white p-5">
      <h2 className="font-bold text-[#17233F]">Verified status</h2>
      {skills.map((k) => (
        <div key={k.skillId} className="flex flex-wrap justify-between gap-2 text-sm">
          <span>{k.skillName}: {k.currentLevelName ?? "Not Assessed"} (required {k.requiredLevelName})</span>
          {(k.gap == null || k.gap > 0) && (
            <Link className="font-semibold text-indigo-600"
              to={`/learner/assessments?skill=${encodeURIComponent(k.skillName)}`}>
              Take assessment
            </Link>
          )}
        </div>
      ))}
    </section>
  );
}

export default function MySkills() {
  const [skills, setSkills] = useState([]);

  const [levels, setLevels] = useState([]);

  const [selectedLevels, setSelectedLevels] = useState({});

  const [search, setSearch] = useState("");

  const [loading, setLoading] = useState(true);

  const [saving, setSaving] = useState(false);

  const [error, setError] = useState("");

  const [success, setSuccess] = useState("");

  // ========================================================
  // AUTO HIDE SUCCESS MESSAGE AFTER 4 SECONDS
  // ========================================================

  useEffect(() => {
    if (!success) return;

    const timer = setTimeout(() => {
      setSuccess("");
    }, 4000);

    return () => clearTimeout(timer);
  }, [success]);

  // ========================================================
  // LOAD SKILLS AND LEVELS
  // ========================================================

  async function loadMySkills(showLoader = true) {
    if (showLoader) {
      setLoading(true);
    }

    setError("");

    try {
      const [skillsData, levelsData] = await Promise.all([
        apiRequest("/api/LearnerSkill/my-skills"),
        apiRequest("/api/LearnerSkill/levels"),
      ]);

      const normalizedSkills = Array.isArray(skillsData)
        ? skillsData.map(normalizeSkill)
        : [];

      const normalizedLevels = Array.isArray(levelsData)
        ? levelsData
            .map(normalizeLevel)
            .sort((a, b) => a.levelNumber - b.levelNumber)
        : [];

      setSkills(normalizedSkills);
      setLevels(normalizedLevels);

      // Load the saved self-reported level.
      // Do not use the verified level as the dropdown value.
      const initialSelections = {};

      normalizedSkills.forEach((skill) => {
        initialSelections[skill.skillId] =
          skill.selfReportedSkillLevelId != null
            ? String(skill.selfReportedSkillLevelId)
            : "";
      });

      setSelectedLevels(initialSelections);

      return true;
    } catch (err) {
      setError(err.message || "Unable to load your skills.");
      return false;
    } finally {
      if (showLoader) {
        setLoading(false);
      }
    }
  }

  useEffect(() => {
    loadMySkills();
  }, []);

  // ========================================================
  // SEARCH SKILLS
  // ========================================================

  const filteredSkills = useMemo(() => {
    const searchText = search.trim().toLowerCase();

    return skills.filter((skill) => {
      return (
        skill.skillName.toLowerCase().includes(searchText) ||
        skill.description.toLowerCase().includes(searchText)
      );
    });
  }, [skills, search]);

  // ========================================================
  // STATISTICS
  // ========================================================

  const selectedCount = skills.filter(
    (skill) => selectedLevels[skill.skillId]
  ).length;

  const savedCount = skills.filter(
    (skill) => skill.selfReportedSkillLevelId != null
  ).length;

  const verifiedCount = skills.filter(
    (skill) => skill.isSkillVerified
  ).length;

  const pendingCount = skills.length - savedCount;

  // ========================================================
  // CHECK UNSAVED CHANGES
  // ========================================================

  const hasUnsavedChanges = skills.some((skill) => {
    const selectedLevel =
      selectedLevels[skill.skillId] || "";

    const savedLevel =
      skill.selfReportedSkillLevelId != null
        ? String(skill.selfReportedSkillLevelId)
        : "";

    return selectedLevel !== savedLevel;
  });

  // ========================================================
  // HANDLE LEVEL CHANGE
  // ========================================================

  function handleLevelChange(skillId, levelId) {
    setSelectedLevels((previous) => ({
      ...previous,
      [skillId]: levelId,
    }));

    setError("");
    setSuccess("");
  }

  // ========================================================
  // SAVE SELF-REPORTED SKILLS
  // ========================================================

  async function handleSave() {
    const selectedSkills = skills
      .filter((skill) => selectedLevels[skill.skillId])
      .map((skill) => ({
        skillId: Number(skill.skillId),
        skillLevelId: Number(selectedLevels[skill.skillId]),
      }));

    if (selectedSkills.length === 0) {
      setError("Please select a level for at least one skill.");
      return;
    }

    if (!hasUnsavedChanges) {
      setError("There are no changes to save.");
      return;
    }

    setSaving(true);
    setError("");
    setSuccess("");

    try {
      await apiRequest("/api/LearnerSkill/my-skills", {
        method: "PUT",
        body: JSON.stringify(selectedSkills),
      });

      // Reload saved values without showing the full-page loader.
      const refreshed = await loadMySkills(false);

      if (refreshed) {
        setSuccess(
          "Your self-reported skill levels have been saved successfully."
        );
      } else {
        setSuccess(
          "Your skills were saved. Refresh the page to load the latest values."
        );
      }
    } catch (err) {
      setError(err.message || "Unable to save your skills.");
    } finally {
      setSaving(false);
    }
  }

  // ========================================================
  // RENDER
  // ========================================================

  return (
    <DashboardLayout role="Learner">
      <div className="space-y-7">

        {/* PAGE HEADER */}

        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <p className="text-sm font-medium text-slate-500">
              Learner Workspace
            </p>

            <h1 className="mt-2 text-3xl font-bold text-[#17233F]">
              My Skills
            </h1>

            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">
              Add your current skill levels based on your knowledge
              and experience. These levels help SkillMesh understand
              your current proficiency.
            </p>
          </div>

          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-50 text-[#5540F5]">
            <Brain size={27} />
          </div>
        </div>

        {/* ERROR */}

        {error && (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700"
          >
            <AlertCircle
              size={18}
              className="mt-0.5 shrink-0"
            />
            <p>{error}</p>
          </div>
        )}

        {/* SUCCESS */}

        {success && (
          <div
            role="status"
            className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700"
          >
            <CheckCircle2
              size={18}
              className="mt-0.5 shrink-0"
            />
            <p>{success}</p>
          </div>
        )}

        <VerifiedStatus />

        {/* SUMMARY CARDS */}

        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">

          {/* REQUIRED SKILLS */}

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Required skills
              </p>

              <span className="rounded-xl bg-indigo-50 p-2 text-[#5540F5]">
                <Target size={19} />
              </span>
            </div>

            <p className="mt-4 text-3xl font-bold text-[#17233F]">
              {loading ? "—" : skills.length}
            </p>

            <p className="mt-1 text-xs text-slate-500">
              Skills mapped to your target role
            </p>
          </div>

          {/* SELF-REPORTED SKILLS */}

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Self-reported levels
              </p>

              <span className="rounded-xl bg-emerald-50 p-2 text-emerald-600">
                <CheckCircle2 size={19} />
              </span>
            </div>

            <p className="mt-4 text-3xl font-bold text-[#17233F]">
              {loading ? "—" : `${savedCount}/${skills.length}`}
            </p>

            <p className="mt-1 text-xs text-slate-500">
              Saved skill levels
            </p>
          </div>

          {/* VERIFIED SKILLS */}

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Verified skills
              </p>

              <span className="rounded-xl bg-amber-50 p-2 text-amber-600">
                <ShieldCheck size={19} />
              </span>
            </div>

            <p className="mt-4 text-3xl font-bold text-[#17233F]">
              {loading ? "—" : verifiedCount}
            </p>

            <p className="mt-1 text-xs text-slate-500">
              Confirmed through assessment
            </p>
          </div>
        </section>

        {/* IMPORTANT NOTE */}

        <section className="flex items-start gap-3 rounded-xl border border-indigo-100 bg-indigo-50/70 p-4">
          <ShieldCheck
            size={20}
            className="mt-0.5 shrink-0 text-[#5540F5]"
          />

          <div>
            <h3 className="text-sm font-semibold text-[#17233F]">
              Self-reported and verified levels are different
            </h3>

            <p className="mt-1 text-sm leading-6 text-slate-600">
              The levels you enter here are self-reported estimates.
              They do not automatically become verified. SkillMesh
              will use assessment results to verify skills later.
            </p>
          </div>
        </section>

        {/* SKILLS SECTION */}

        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">

          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <h2 className="text-lg font-bold text-[#17233F]">
                Skills for your target role
              </h2>

              <p className="mt-1 text-sm text-slate-500">
                Enter your estimated level for each required skill.
              </p>
            </div>

            <div className="relative w-full sm:max-w-xs">
              <Search
                size={17}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />

              <input
                type="text"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search skills..."
                className="w-full rounded-xl border border-slate-200 py-2.5 pl-10 pr-4 text-sm outline-none transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
              />
            </div>
          </div>

          {/* LOADING */}

          {loading ? (
            <div className="flex min-h-48 items-center justify-center gap-3 text-sm text-slate-500">
              <RefreshCw
                size={19}
                className="animate-spin"
              />
              Loading your skills...
            </div>
          ) : skills.length === 0 ? (
            <div className="mt-6 rounded-xl border border-dashed border-slate-300 p-8 text-center">
              <BookOpen
                size={32}
                className="mx-auto text-slate-400"
              />

              <h3 className="mt-3 font-semibold text-[#17233F]">
                No skills found for your career goal
              </h3>

              <p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-slate-500">
                First select a career goal and make sure your
                target job role has skills mapped by the administrator.
              </p>
            </div>
          ) : filteredSkills.length === 0 ? (
            <div className="mt-6 rounded-xl border border-dashed border-slate-300 p-8 text-center">
              <Search
                size={28}
                className="mx-auto text-slate-400"
              />

              <p className="mt-3 text-sm text-slate-500">
                No skills match your search.
              </p>
            </div>
          ) : (
            <div className="mt-6 space-y-4">
              {filteredSkills.map((skill) => {
                const selectedLevel =
                  selectedLevels[skill.skillId] || "";

                const savedLevel =
                  skill.selfReportedSkillLevelId != null
                    ? String(skill.selfReportedSkillLevelId)
                    : "";

                const hasUnsavedChange =
                  selectedLevel !== savedLevel;

                return (
                  <div
                    key={skill.skillId}
                    className="rounded-xl border border-slate-200 p-5 transition hover:border-indigo-200"
                  >
                    <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">

                      {/* SKILL DETAILS */}

                      <div className="flex min-w-0 items-start gap-3">
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-[#5540F5]">
                          <Brain size={20} />
                        </div>

                        <div className="min-w-0">
                          <h3 className="font-bold text-[#17233F]">
                            {skill.skillName}
                          </h3>

                          <p className="mt-1 text-sm text-slate-500">
                            {skill.description ||
                              "No description available."}
                          </p>

                          <div className="mt-3 flex flex-wrap items-center gap-2">

                            <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-[#5540F5]">
                              Required: {skill.requiredLevelName}
                            </span>

                            {hasUnsavedChange ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700">
                                <AlertTriangle size={13} />
                                Unsaved change
                              </span>
                            ) : savedLevel ? (
                              <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700">
                                Self-reported
                              </span>
                            ) : (
                              <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-500">
                                Not assessed
                              </span>
                            )}

                            {skill.isSkillVerified && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
                                <ShieldCheck size={13} />
                                Verified
                              </span>
                            )}
                          </div>

                          {/* VERIFIED LEVEL */}

                          {skill.isSkillVerified && (
                            <p className="mt-2 text-xs font-medium text-emerald-700">
                              Assessment-verified level:{" "}
                              {skill.currentLevelName || "Available"}
                            </p>
                          )}
                        </div>
                      </div>

                      {/* SELF-REPORTED LEVEL */}

                      <div className="w-full lg:max-w-xs">
                        <label
                          htmlFor={`skill-${skill.skillId}`}
                          className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-500"
                        >
                          Your self-reported level
                        </label>

                        <select
                          id={`skill-${skill.skillId}`}
                          value={selectedLevel}
                          onChange={(event) =>
                            handleLevelChange(
                              skill.skillId,
                              event.target.value
                            )
                          }
                          className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700 outline-none transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
                        >
                         <option value="" disabled={savedLevel !== ""}>
  Select your level
</option>

                          {levels.map((level) => (
                            <option
                              key={level.skillLevelId}
                              value={level.skillLevelId}
                            >
                              {level.levelName}
                            </option>
                          ))}
                        </select>

                        {skill.selfReportedLevelName && (
                          <p className="mt-2 text-xs text-slate-500">
                            Previously saved:{" "}
                            {skill.selfReportedLevelName}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* SAVE BUTTON */}

          <div className="mt-7 flex flex-col-reverse justify-between gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:items-center">

            <p className="text-xs text-slate-400">
              {pendingCount} skill(s) have no saved self-reported level.
              {selectedCount > 0 &&
                ` ${selectedCount} skill(s) currently have a selected level.`}
            </p>

            <button
              type="button"
              onClick={handleSave}
              disabled={
                loading ||
                saving ||
                skills.length === 0 ||
                !hasUnsavedChanges
              }
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#5540F5] px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[#4430DF] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving ? (
                <>
                  <RefreshCw
                    size={16}
                    className="animate-spin"
                  />
                  Saving...
                </>
              ) : (
                <>
                  <Save size={16} />
                  Save My Skills
                </>
              )}
            </button>
          </div>
        </section>
      </div>
    </DashboardLayout>
  );
}