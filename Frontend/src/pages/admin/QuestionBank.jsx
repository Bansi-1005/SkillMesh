
import { useCallback, useEffect, useMemo, useState } from "react";

import {
  Plus,
  Search,
  Pencil,
  Power,
  RefreshCw,
  X,
  BookOpen,
  Brain,
  CheckCircle2,
  AlertCircle,
  FileQuestion,
  Filter,
  ChevronDown,
  Save,
  ShieldCheck,
  AlertTriangle,
} from "lucide-react";

import DashboardLayout from "../../components/DashboardLayout";

const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || "http://localhost:5182"
).replace(/\/+$/, "");

const PAGE_SIZE = 30;

const DIFFICULTIES = [
  "Beginner",
  "Basic",
  "Intermediate",
  "Advanced",
  "Expert",
  "Master",
];

const emptyForm = {
  skillId: "",
  questionText: "",
  optionA: "",
  optionB: "",
  optionC: "",
  optionD: "",
  correctOption: "A",
  difficultyLevel: "Intermediate",
};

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

  const responseText = await response.text();

  let data = null;

  try {
    data = responseText ? JSON.parse(responseText) : null;
  } catch {
    data = responseText;
  }

  if (response.status === 401) {
    throw new Error("Your session may have expired. Please sign in again.");
  }

  if (response.status === 403) {
    throw new Error("Only Admin users can manage the Question Bank.");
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
// RESPONSE HELPERS
// ==========================================================

function getArrayResponse(data) {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.data)) return data.data;
  if (Array.isArray(data?.items)) return data.items;
  return [];
}

function normalizeQuestion(item) {
  return {
    questionBankId: item.questionBankId ?? item.QuestionBankId,
    skillId: item.skillId ?? item.SkillId ?? null,
    skillName: item.skillName ?? item.SkillName ?? "General",
    questionText: item.questionText ?? item.QuestionText ?? "",
    optionA: item.optionA ?? item.OptionA ?? "",
    optionB: item.optionB ?? item.OptionB ?? "",
    optionC: item.optionC ?? item.OptionC ?? "",
    optionD: item.optionD ?? item.OptionD ?? "",
    correctOption: item.correctOption ?? item.CorrectOption ?? "A",
    difficultyLevel:
      item.difficultyLevel ?? item.DifficultyLevel ?? "Intermediate",
    isActive: item.isActive ?? item.IsActive ?? false,
    createdAt: item.createdAt ?? item.CreatedAt ?? null,
  };
}

function getSkillId(skill) {
  return skill.skillId ?? skill.SkillId;
}

function getSkillName(skill) {
  return skill.skillName ?? skill.SkillName ?? "Unknown skill";
}

// ==========================================================
// SMALL COMPONENTS
// ==========================================================

function StatCard({ title, value, icon: Icon, color }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-slate-500">{title}</p>
          <p className="mt-2 text-3xl font-bold text-[#17233F]">{value}</p>
        </div>

        <div className={`rounded-xl p-3 ${color}`}>
          <Icon size={22} />
        </div>
      </div>
    </div>
  );
}

function DifficultyBadge({ value }) {
  const styles = {
    Beginner: "bg-sky-50 text-sky-700",
    Basic: "bg-cyan-50 text-cyan-700",
    Intermediate: "bg-indigo-50 text-indigo-700",
    Advanced: "bg-violet-50 text-violet-700",
    Expert: "bg-amber-50 text-amber-700",
    Master: "bg-rose-50 text-rose-700",
  };

  return (
    <span
      className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
        styles[value] || "bg-slate-100 text-slate-600"
      }`}
    >
      {value}
    </span>
  );
}

function StatusBadge({ active }) {
  return (
    <span
      className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
        active
          ? "bg-emerald-50 text-emerald-700"
          : "bg-slate-100 text-slate-500"
      }`}
    >
      {active ? "Active" : "Inactive"}
    </span>
  );
}

// ==========================================================
// QUESTION BANK PAGE
// ==========================================================

export default function QuestionBank() {
  const [questions, setQuestions] = useState([]);
  const [skills, setSkills] = useState([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [search, setSearch] = useState("");
  const [skillFilter, setSkillFilter] = useState("All");
  const [difficultyFilter, setDifficultyFilter] = useState("All");
  const [statusFilter, setStatusFilter] = useState("All");

  // Pagination: show 30 questions initially.
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyForm);

  // Activate / Deactivate confirmation
  const [statusConfirmation, setStatusConfirmation] = useState(null);
  const [statusUpdating, setStatusUpdating] = useState(false);

  // ========================================================
  // LOAD DATA
  // ========================================================

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const [questionData, skillData] = await Promise.all([
        apiRequest("/api/QuestionBank"),
        apiRequest("/api/Assessment/skills"),
      ]);

      setQuestions(getArrayResponse(questionData).map(normalizeQuestion));
      setSkills(getArrayResponse(skillData));

      // Reset pagination after refreshing data.
      setVisibleCount(PAGE_SIZE);
    } catch (err) {
      setError(err.message || "Unable to load Question Bank.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // ========================================================
  // SUCCESS MESSAGE AUTO HIDE
  // ========================================================

  useEffect(() => {
    if (!success) return;

    const timer = setTimeout(() => {
      setSuccess("");
    }, 4000);

    return () => clearTimeout(timer);
  }, [success]);

  // ========================================================
  // SUMMARY
  // ========================================================

  const stats = useMemo(() => {
    return {
      total: questions.length,
      active: questions.filter((q) => q.isActive).length,
      inactive: questions.filter((q) => !q.isActive).length,
      skills: new Set(
        questions
          .filter((q) => q.skillId != null)
          .map((q) => q.skillId)
      ).size,
    };
  }, [questions]);

  // ========================================================
  // FILTER QUESTIONS
  // ========================================================

  const filteredQuestions = useMemo(() => {
    const text = search.trim().toLowerCase();

    return questions.filter((question) => {
      const matchesSearch =
        question.questionText.toLowerCase().includes(text) ||
        question.skillName.toLowerCase().includes(text);

      const matchesSkill =
        skillFilter === "All" ||
        String(question.skillId ?? "") === skillFilter;

      const matchesDifficulty =
        difficultyFilter === "All" ||
        question.difficultyLevel === difficultyFilter;

      const matchesStatus =
        statusFilter === "All" ||
        (statusFilter === "Active" && question.isActive) ||
        (statusFilter === "Inactive" && !question.isActive);

      return (
        matchesSearch &&
        matchesSkill &&
        matchesDifficulty &&
        matchesStatus
      );
    });
  }, [
    questions,
    search,
    skillFilter,
    difficultyFilter,
    statusFilter,
  ]);

  // ========================================================
  // PAGINATION
  // ========================================================

  const visibleQuestions = useMemo(() => {
    return filteredQuestions.slice(0, visibleCount);
  }, [filteredQuestions, visibleCount]);

  const hasMoreQuestions = visibleCount < filteredQuestions.length;

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [search, skillFilter, difficultyFilter, statusFilter]);

  function handleLoadMore() {
    setVisibleCount((current) =>
      Math.min(current + PAGE_SIZE, filteredQuestions.length)
    );
  }

  // ========================================================
  // FORM HANDLING
  // ========================================================

  function updateForm(name, value) {
    setForm((current) => ({
      ...current,
      [name]: value,
    }));
  }

  function openCreateModal() {
    setEditingId(null);
    setForm(emptyForm);
    setError("");
    setShowModal(true);
  }

  function openEditModal(question) {
    setEditingId(question.questionBankId);

    setForm({
      skillId: question.skillId ?? "",
      questionText: question.questionText,
      optionA: question.optionA,
      optionB: question.optionB,
      optionC: question.optionC,
      optionD: question.optionD,
      correctOption: question.correctOption,
      difficultyLevel: question.difficultyLevel,
    });

    setError("");
    setShowModal(true);
  }

  function closeModal() {
    if (saving) return;

    setShowModal(false);
    setEditingId(null);
    setForm(emptyForm);
    setError("");
  }

  // ========================================================
  // VALIDATE FORM
  // ========================================================

  function validateForm() {
    if (form.questionText.trim().length < 5) {
      return "Question must contain at least 5 characters.";
    }

    if (!form.optionA.trim() || !form.optionB.trim()) {
      return "Option A and Option B are required.";
    }

    const correctValue = form[`option${form.correctOption}`];

    if (!correctValue?.trim()) {
      return `Option ${form.correctOption} must contain a value because it is marked correct.`;
    }

    return "";
  }

  // ========================================================
  // SAVE QUESTION
  // ========================================================

  async function handleSave(event) {
    event.preventDefault();

    const validationError = validateForm();

    if (validationError) {
      setError(validationError);
      return;
    }

    setSaving(true);
    setError("");
    setSuccess("");

    const payload = {
      skillId: form.skillId ? Number(form.skillId) : null,
      questionText: form.questionText.trim(),
      optionA: form.optionA.trim(),
      optionB: form.optionB.trim(),
      optionC: form.optionC.trim() || null,
      optionD: form.optionD.trim() || null,
      correctOption: form.correctOption,
      difficultyLevel: form.difficultyLevel,
    };

    try {
      if (editingId) {
        await apiRequest(`/api/QuestionBank/${editingId}`, {
          method: "PUT",
          body: JSON.stringify(payload),
        });

        setSuccess("Question updated successfully.");
      } else {
        await apiRequest("/api/QuestionBank", {
          method: "POST",
          body: JSON.stringify(payload),
        });

        setSuccess("Question added to Question Bank successfully.");
      }

      setShowModal(false);
      setEditingId(null);
      setForm(emptyForm);

      await loadData();
    } catch (err) {
      setError(err.message || "Unable to save question.");
    } finally {
      setSaving(false);
    }
  }

  // ========================================================
  // OPEN STATUS CONFIRMATION
  // ========================================================

  function toggleStatus(question) {
    if (statusUpdating) return;

    setError("");
    setSuccess("");
    setStatusConfirmation(question);
  }

  // ========================================================
  // CONFIRM ACTIVATE / DEACTIVATE
  // ========================================================

  async function confirmStatusChange() {
    if (!statusConfirmation || statusUpdating) return;

    const question = statusConfirmation;
    const nextStatus = !question.isActive;

    setStatusUpdating(true);
    setError("");
    setSuccess("");

    try {
      await apiRequest(
        `/api/QuestionBank/${question.questionBankId}/status`,
        {
          method: "PATCH",
          body: JSON.stringify({
            isActive: nextStatus,
          }),
        }
      );

      setQuestions((currentQuestions) =>
        currentQuestions.map((item) =>
          String(item.questionBankId) ===
          String(question.questionBankId)
            ? { ...item, isActive: nextStatus }
            : item
        )
      );

      setSuccess(
        nextStatus
          ? "Question activated successfully."
          : "Question deactivated successfully."
      );

      setStatusConfirmation(null);
    } catch (err) {
      setError(err.message || "Unable to update question status.");
      setStatusConfirmation(null);
    } finally {
      setStatusUpdating(false);
    }
  }

  // ========================================================
  // RENDER
  // ========================================================

  return (
    <DashboardLayout role="Admin" title="Question Bank">
      <div className="space-y-7">

        {/* HEADER */}

        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <p className="text-sm font-medium text-slate-500">
              Admin Workspace
            </p>

            <h1 className="mt-2 text-3xl font-bold text-[#17233F]">
              Question Bank
            </h1>

            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">
              Create and manage reusable MCQ questions.
              Add questions here and use them later in assessment drafts.
            </p>
          </div>

          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#5540F5] px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[#4430DF]"
          >
            <Plus size={18} />
            Add Question
          </button>
        </div>

        {/* ALERTS */}

        {error && !showModal && (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700"
          >
            <AlertCircle size={18} className="mt-0.5 shrink-0" />
            {error}
          </div>
        )}

        {success && (
          <div
            role="status"
            className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700"
          >
            <CheckCircle2 size={18} />
            {success}
          </div>
        )}

        {/* SUMMARY CARDS */}

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            title="Total Questions"
            value={stats.total}
            icon={FileQuestion}
            color="bg-indigo-50 text-indigo-600"
          />

          <StatCard
            title="Active Questions"
            value={stats.active}
            icon={CheckCircle2}
            color="bg-emerald-50 text-emerald-600"
          />

          <StatCard
            title="Inactive Questions"
            value={stats.inactive}
            icon={Power}
            color="bg-slate-100 text-slate-600"
          />

          <StatCard
            title="Skills Covered"
            value={stats.skills}
            icon={Brain}
            color="bg-violet-50 text-violet-600"
          />
        </div>

        {/* FILTERS */}

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center gap-2">
            <Filter size={18} className="text-[#5540F5]" />

            <h2 className="font-semibold text-[#17233F]">
              Search and filter questions
            </h2>
          </div>

          <div className="grid gap-3 lg:grid-cols-4">
            <div className="relative">
              <Search
                size={17}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />

              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search questions..."
                className="w-full rounded-xl border border-slate-200 py-3 pl-10 pr-4 text-sm outline-none transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
              />
            </div>

            <div className="relative">
              <select
                value={skillFilter}
                onChange={(e) => setSkillFilter(e.target.value)}
                className="w-full appearance-none rounded-xl border border-slate-200 bg-white px-4 py-3 pr-10 text-sm text-slate-700 outline-none transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
              >
                <option value="All">All skills</option>

                {skills.map((skill) => (
                  <option
                    key={getSkillId(skill)}
                    value={String(getSkillId(skill))}
                  >
                    {getSkillName(skill)}
                  </option>
                ))}
              </select>

              <ChevronDown
                size={16}
                className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
            </div>

            <div className="relative">
              <select
                value={difficultyFilter}
                onChange={(e) => setDifficultyFilter(e.target.value)}
                className="w-full appearance-none rounded-xl border border-slate-200 bg-white px-4 py-3 pr-10 text-sm text-slate-700 outline-none transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
              >
                <option value="All">All difficulties</option>

                {DIFFICULTIES.map((difficulty) => (
                  <option key={difficulty} value={difficulty}>
                    {difficulty}
                  </option>
                ))}
              </select>

              <ChevronDown
                size={16}
                className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
            </div>

            <div className="relative">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="w-full appearance-none rounded-xl border border-slate-200 bg-white px-4 py-3 pr-10 text-sm text-slate-700 outline-none transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
              >
                <option value="All">All statuses</option>
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
              </select>

              <ChevronDown
                size={16}
                className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
            </div>
          </div>
        </section>

        {/* QUESTION TABLE */}

        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-col justify-between gap-3 border-b border-slate-100 p-5 sm:flex-row sm:items-center">
            <div>
              <h2 className="text-lg font-bold text-[#17233F]">
                Question Library
              </h2>

              <p className="mt-1 text-sm text-slate-500">
                Showing {Math.min(visibleCount, filteredQuestions.length)} of{" "}
                {filteredQuestions.length} matching question(s)
              </p>
            </div>

            <button
              type="button"
              onClick={loadData}
              disabled={loading}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw
                size={16}
                className={loading ? "animate-spin" : ""}
              />
              Refresh
            </button>
          </div>

          {loading ? (
            <div className="p-12 text-center text-sm text-slate-500">
              <RefreshCw
                size={22}
                className="mx-auto mb-3 animate-spin text-[#5540F5]"
              />
              Loading Question Bank...
            </div>
          ) : filteredQuestions.length === 0 ? (
            <div className="p-12 text-center">
              <BookOpen
                size={34}
                className="mx-auto text-slate-300"
              />

              <h3 className="mt-4 font-semibold text-[#17233F]">
                No questions found
              </h3>

              <p className="mt-1 text-sm text-slate-500">
                Add a question or change your search filters.
              </p>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[900px] text-left">
                  <thead className="bg-slate-50 text-xs uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-5 py-4">Question</th>
                      <th className="px-5 py-4">Skill</th>
                      <th className="px-5 py-4">Difficulty</th>
                      <th className="px-5 py-4">Correct option</th>
                      <th className="px-5 py-4">Status</th>
                      <th className="px-5 py-4 text-right">Actions</th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-100">
                    {visibleQuestions.map((question) => (
                      <tr
                        key={question.questionBankId}
                        className="transition hover:bg-slate-50/70"
                      >
                        <td className="max-w-md px-5 py-4">
                          <p className="line-clamp-2 text-sm font-semibold text-[#17233F]">
                            {question.questionText}
                          </p>

                          <p className="mt-1 text-xs text-slate-400">
                            ID: {question.questionBankId}
                          </p>
                        </td>

                        <td className="px-5 py-4 text-sm text-slate-600">
                          {question.skillName || "General"}
                        </td>

                        <td className="px-5 py-4">
                          <DifficultyBadge value={question.difficultyLevel} />
                        </td>

                        <td className="px-5 py-4">
                          <span className="rounded-lg bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-700">
                            Option {question.correctOption}
                          </span>
                        </td>

                        <td className="px-5 py-4">
                          <StatusBadge active={question.isActive} />
                        </td>

                        <td className="px-5 py-4">
                          <div className="flex items-center justify-end gap-3">
                            <button
                              type="button"
                              onClick={() => openEditModal(question)}
                              disabled={!question.isActive}
                              title="Edit question"
                              className="rounded-lg border border-slate-200 p-2 text-slate-500 transition hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-600 disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              <Pencil size={16} />
                            </button>

                            <button
                              type="button"
                              role="switch"
                              aria-checked={question.isActive}
                              aria-label={
                                question.isActive
                                  ? "Deactivate question"
                                  : "Activate question"
                              }
                              title={
                                question.isActive
                                  ? "Deactivate question"
                                  : "Activate question"
                              }
                              onClick={() => toggleStatus(question)}
                              disabled={statusUpdating}
                              className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 ${
                                question.isActive
                                  ? "bg-emerald-500 focus:ring-emerald-300"
                                  : "bg-slate-300 focus:ring-slate-300"
                              }`}
                            >
                              <span
                                className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-md transition-transform duration-200 ${
                                  question.isActive
                                    ? "translate-x-6"
                                    : "translate-x-1"
                                }`}
                              />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* LOAD MORE QUESTIONS */}

              <div className="flex flex-col items-center justify-between gap-3 border-t border-slate-100 bg-white px-5 py-4 sm:flex-row">
                <p className="text-sm text-slate-500">
                  Showing{" "}
                  <span className="font-semibold text-[#17233F]">
                    {visibleQuestions.length}
                  </span>{" "}
                  of{" "}
                  <span className="font-semibold text-[#17233F]">
                    {filteredQuestions.length}
                  </span>{" "}
                  questions
                </p>

                {hasMoreQuestions ? (
                  <button
                    type="button"
                    onClick={handleLoadMore}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#5540F5] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#4430DF]"
                  >
                    <ChevronDown size={17} />
                    Load More Questions

                    <span className="rounded-full bg-white/20 px-2 py-0.5 text-xs">
                      +{Math.min(
                        PAGE_SIZE,
                        filteredQuestions.length - visibleCount
                      )}
                    </span>
                  </button>
                ) : (
                  <span className="text-sm font-medium text-emerald-600">
                    All matching questions are displayed.
                  </span>
                )}
              </div>
            </>
          )}
        </section>
      </div>

      {/* ====================================================
          CREATE / EDIT MODAL
      ==================================================== */}

      {showModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#111D3A]/60 p-4 backdrop-blur-sm"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) closeModal();
          }}
        >
          <div className="my-auto w-full max-w-3xl overflow-hidden rounded-2xl bg-white shadow-2xl">

            {/* MODAL HEADER */}

            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-5">
              <div>
                <h2 className="text-xl font-bold text-[#17233F]">
                  {editingId ? "Edit Question" : "Add New Question"}
                </h2>

                <p className="mt-1 text-sm text-slate-500">
                  Add an MCQ to your reusable Question Bank.
                </p>
              </div>

              <button
                type="button"
                onClick={closeModal}
                disabled={saving}
                className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 disabled:opacity-40"
              >
                <X size={20} />
              </button>
            </div>

            {/* MODAL FORM */}

            <form onSubmit={handleSave}>
              <div className="max-h-[70vh] space-y-5 overflow-y-auto p-6">

                {error && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700"
                  >
                    <AlertCircle
                      size={17}
                      className="mt-0.5 shrink-0"
                    />
                    {error}
                  </div>
                )}

                {/* SKILL AND DIFFICULTY */}

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-2 block text-sm font-semibold text-slate-700">
                      Related Skill
                    </label>

                    <div className="relative">
                      <select
                        value={form.skillId}
                        onChange={(e) =>
                          updateForm("skillId", e.target.value)
                        }
                        className="w-full appearance-none rounded-xl border border-slate-200 bg-white px-4 py-3 pr-10 text-sm outline-none transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
                      >
                        <option value="">General question (no skill)</option>

                        {skills.map((skill) => (
                          <option
                            key={getSkillId(skill)}
                            value={getSkillId(skill)}
                          >
                            {getSkillName(skill)}
                          </option>
                        ))}
                      </select>

                      <ChevronDown
                        size={16}
                        className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"
                      />
                    </div>

                    <p className="mt-1.5 text-xs text-slate-400">
                      Select a skill to help organize and reuse questions.
                    </p>
                  </div>

                  <div>
                    <label className="mb-2 block text-sm font-semibold text-slate-700">
                      Difficulty Level
                    </label>

                    <div className="relative">
                      <select
                        value={form.difficultyLevel}
                        onChange={(e) =>
                          updateForm("difficultyLevel", e.target.value)
                        }
                        className="w-full appearance-none rounded-xl border border-slate-200 bg-white px-4 py-3 pr-10 text-sm outline-none transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
                      >
                        {DIFFICULTIES.map((difficulty) => (
                          <option key={difficulty} value={difficulty}>
                            {difficulty}
                          </option>
                        ))}
                      </select>

                      <ChevronDown
                        size={16}
                        className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"
                      />
                    </div>
                  </div>
                </div>

                {/* QUESTION */}

                <div>
                  <label className="mb-2 block text-sm font-semibold text-slate-700">
                    Question <span className="text-rose-500">*</span>
                  </label>

                  <textarea
                    value={form.questionText}
                    onChange={(e) =>
                      updateForm("questionText", e.target.value)
                    }
                    rows={3}
                    maxLength={1000}
                    required
                    placeholder="Enter your question here..."
                    className="w-full resize-y rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none transition placeholder:text-slate-400 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
                  />

                  <p className="mt-1 text-right text-xs text-slate-400">
                    {form.questionText.length}/1000
                  </p>
                </div>

                {/* OPTIONS */}

                <div>
                  <div className="mb-3 flex items-center justify-between">
                    <label className="text-sm font-semibold text-slate-700">
                      Answer Options
                    </label>

                    <span className="text-xs text-slate-400">
                      A and B are required
                    </span>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    {["A", "B", "C", "D"].map((letter) => {
                      const field = `option${letter}`;
                      const isCorrect = form.correctOption === letter;

                      return (
                        <div
                          key={letter}
                          className={`rounded-xl border p-4 transition ${
                            isCorrect
                              ? "border-emerald-300 bg-emerald-50/50"
                              : "border-slate-200 bg-white"
                          }`}
                        >
                          <div className="mb-2 flex items-center justify-between gap-2">
                            <label
                              htmlFor={field}
                              className="text-sm font-semibold text-slate-700"
                            >
                              Option {letter}
                              {["A", "B"].includes(letter) && (
                                <span className="ml-1 text-rose-500">*</span>
                              )}
                            </label>

                            <button
                              type="button"
                              onClick={() =>
                                updateForm("correctOption", letter)
                              }
                              disabled={!form[field].trim()}
                              className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 ${
                                isCorrect
                                  ? "bg-emerald-600 text-white"
                                  : "bg-slate-100 text-slate-500 hover:bg-indigo-50 hover:text-indigo-600"
                              }`}
                            >
                              {isCorrect ? "✓ Correct" : "Mark correct"}
                            </button>
                          </div>

                          <textarea
                            id={field}
                            value={form[field]}
                            onChange={(e) =>
                              updateForm(field, e.target.value)
                            }
                            rows={2}
                            maxLength={500}
                            required={["A", "B"].includes(letter)}
                            placeholder={`Enter option ${letter}...`}
                            className="w-full resize-y rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="rounded-xl border border-indigo-100 bg-indigo-50/70 p-4">
                  <div className="flex items-start gap-2">
                    <CheckCircle2
                      size={18}
                      className="mt-0.5 shrink-0 text-[#5540F5]"
                    />

                    <p className="text-xs leading-5 text-slate-600">
                      The correct answer is stored securely in the Question
                      Bank. In a learner assessment, the API must return
                      options without exposing the correct answer.
                    </p>
                  </div>
                </div>
              </div>

              {/* MODAL FOOTER */}

              <div className="flex flex-col-reverse justify-end gap-3 border-t border-slate-100 bg-slate-50 px-6 py-4 sm:flex-row">
                <button
                  type="button"
                  onClick={closeModal}
                  disabled={saving}
                  className="rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#5540F5] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#4430DF] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {saving ? (
                    <RefreshCw size={16} className="animate-spin" />
                  ) : (
                    <Save size={16} />
                  )}

                  {saving
                    ? "Saving..."
                    : editingId
                      ? "Save Changes"
                      : "Add to Question Bank"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ====================================================
          ACTIVATE / DEACTIVATE CONFIRMATION MODAL
      ==================================================== */}

      {statusConfirmation && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-[#111D3A]/60 p-4 backdrop-blur-sm"
          onMouseDown={(e) => {
            if (
              e.target === e.currentTarget &&
              !statusUpdating
            ) {
              setStatusConfirmation(null);
            }
          }}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="status-modal-title"
            aria-describedby="status-modal-description"
            className="w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl"
          >
            {(() => {
              const activating = !statusConfirmation.isActive;

              return (
                <>
                  {/* HEADER */}

                  <div className="flex items-start gap-4 p-6">
                    <div
                      className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${
                        activating
                          ? "bg-emerald-50 text-emerald-600"
                          : "bg-amber-50 text-amber-600"
                      }`}
                    >
                      {activating ? (
                        <ShieldCheck size={25} />
                      ) : (
                        <AlertTriangle size={25} />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <h2
                        id="status-modal-title"
                        className="text-lg font-bold text-[#17233F]"
                      >
                        {activating
                          ? "Activate Question?"
                          : "Deactivate Question?"}
                      </h2>

                      <p
                        id="status-modal-description"
                        className="mt-2 text-sm leading-6 text-slate-500"
                      >
                        {activating
                          ? "This question will become available for selection when creating new assessment drafts."
                          : "This question will no longer be available for selection in new assessment drafts. Existing published assessments will not be changed."}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => setStatusConfirmation(null)}
                      disabled={statusUpdating}
                      className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 disabled:opacity-40"
                      aria-label="Close confirmation"
                    >
                      <X size={19} />
                    </button>
                  </div>

                  {/* QUESTION DETAILS */}

                  <div className="mx-6 mb-5 rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                      Selected question
                    </p>

                    <p className="mt-2 text-sm font-semibold leading-6 text-[#17233F]">
                      {statusConfirmation.questionText}
                    </p>

                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <span className="rounded-lg bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-600">
                        ID: {statusConfirmation.questionBankId}
                      </span>

                      <span className="rounded-lg bg-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-600">
                        {statusConfirmation.skillName || "General"}
                      </span>

                      <span
                        className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                          activating
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-amber-50 text-amber-700"
                        }`}
                      >
                        {activating
                          ? "Will become Active"
                          : "Will become Inactive"}
                      </span>
                    </div>
                  </div>

                  {/* FOOTER */}

                  <div className="flex flex-col-reverse gap-3 border-t border-slate-100 bg-slate-50 px-6 py-4 sm:flex-row sm:justify-end">
                    <button
                      type="button"
                      onClick={() => setStatusConfirmation(null)}
                      disabled={statusUpdating}
                      className="rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Cancel
                    </button>

                    <button
                      type="button"
                      onClick={confirmStatusChange}
                      disabled={statusUpdating}
                      className={`inline-flex items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition disabled:cursor-not-allowed disabled:opacity-60 ${
                        activating
                          ? "bg-emerald-600 hover:bg-emerald-700"
                          : "bg-rose-600 hover:bg-rose-700"
                      }`}
                    >
                      {statusUpdating ? (
                        <RefreshCw size={16} className="animate-spin" />
                      ) : (
                        <Power size={16} />
                      )}

                      {statusUpdating
                        ? "Updating..."
                        : activating
                          ? "Yes, Activate"
                          : "Yes, Deactivate"}
                    </button>
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
