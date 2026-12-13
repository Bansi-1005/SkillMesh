
import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Plus,
  Pencil,
  Trash2,
  Save,
  X,
  BookOpen,
  ClipboardList,
  Clock,
  CheckCircle2,
  AlertCircle,
  Layers,
  RefreshCw,
  FileQuestion,
  Search,
  Library,
  Check,
  Filter,
  Loader2,
  ShieldCheck,
  AlertTriangle,
} from "lucide-react";

import DashboardLayout from "../../components/DashboardLayout";

const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || "http://localhost:5182"
).replace(/\/+$/, "");

const emptyForm = {
  skillId: "",
  questionText: "",
  optionA: "",
  optionB: "",
  optionC: "",
  optionD: "",
  correctOption: "A",
};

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
    throw new Error("Only Admin users can manage assessment questions.");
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

function getArrayResponse(data) {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.data)) return data.data;
  if (Array.isArray(data?.items)) return data.items;
  return [];
}

function normalizeAssessment(item) {
  if (!item) return null;

  return {
    assessmentId: item.assessmentId ?? item.AssessmentId,
    assessmentName: item.assessmentName ?? item.AssessmentName ?? "",
    assessmentType: item.assessmentType ?? item.AssessmentType ?? "",
    skillId: item.skillId ?? item.SkillId ?? null,
    skillName: item.skillName ?? item.SkillName ?? "",
    description: item.description ?? item.Description ?? "",
    durationMinutes: item.durationMinutes ?? item.DurationMinutes ?? null,
    passingPercentage:
      item.passingPercentage ?? item.PassingPercentage ?? null,
    isActive: item.isActive ?? item.IsActive ?? false,
    versionNumber: item.versionNumber ?? item.VersionNumber ?? null,
    versionStatus: item.versionStatus ?? item.VersionStatus ?? "",
    publishedVersionNumber:
      item.publishedVersionNumber ?? item.PublishedVersionNumber ?? null,
  };
}

function normalizeQuestion(item) {
  return {
    questionId: item.questionId ?? item.QuestionId,
    assessmentId: item.assessmentId ?? item.AssessmentId,
    assessmentVersionId:
      item.assessmentVersionId ?? item.AssessmentVersionId,
    questionBankId: item.questionBankId ?? item.QuestionBankId ?? null,
    skillId: item.skillId ?? item.SkillId ?? null,
    skillName: item.skillName ?? item.SkillName ?? "",
    questionText: item.questionText ?? item.QuestionText ?? "",
    optionA: item.optionA ?? item.OptionA ?? "",
    optionB: item.optionB ?? item.OptionB ?? "",
    optionC: item.optionC ?? item.OptionC ?? "",
    optionD: item.optionD ?? item.OptionD ?? "",
    correctOption: item.correctOption ?? item.CorrectOption ?? "A",
  };
}

function normalizeBankQuestion(item) {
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
  };
}

function getSkillId(skill) {
  return skill.skillId ?? skill.SkillId;
}

function getSkillName(skill) {
  return skill.skillName ?? skill.SkillName ?? "Unknown skill";
}

function AlertMessage({ type = "error", children, onClose }) {
  const success = type === "success";

  return (
    <div
      role={success ? "status" : "alert"}
      className={`mb-5 flex items-start justify-between gap-3 rounded-xl border p-4 text-sm ${
        success
          ? "border-emerald-200 bg-emerald-50 text-emerald-700"
          : "border-rose-200 bg-rose-50 text-rose-700"
      }`}
    >
      <div className="flex items-start gap-2.5">
        {success ? (
          <CheckCircle2 size={19} className="mt-0.5 shrink-0" />
        ) : (
          <AlertCircle size={19} className="mt-0.5 shrink-0" />
        )}
        <div>{children}</div>
      </div>
      {onClose && (
        <button type="button" onClick={onClose} aria-label="Close message">
          <X size={16} />
        </button>
      )}
    </div>
  );
}

function OptionCard({
  option,
  value,
  correct,
  onChange,
  onSelectCorrect,
}) {
  return (
    <div
      className={`rounded-xl border p-4 transition ${
        correct
          ? "border-emerald-300 bg-emerald-50/70"
          : "border-slate-200 bg-white hover:border-indigo-200"
      }`}
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <label
          htmlFor={`option${option}`}
          className="text-sm font-semibold text-slate-700"
        >
          Option {option}
          {["A", "B"].includes(option) && (
            <span className="ml-1 text-rose-500">*</span>
          )}
        </label>

        <button
          type="button"
          onClick={() => onSelectCorrect(option)}
          disabled={!value.trim()}
          className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 ${
            correct
              ? "bg-emerald-600 text-white"
              : "bg-slate-100 text-slate-600 hover:bg-indigo-50 hover:text-indigo-700"
          }`}
        >
          {correct ? "✓ Correct answer" : "Mark correct"}
        </button>
      </div>

      <textarea
        id={`option${option}`}
        name={`option${option}`}
        value={value}
        onChange={onChange}
        required={option === "A" || option === "B"}
        maxLength={500}
        rows={2}
        placeholder={`Enter option ${option}...`}
        className="w-full resize-y rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
      />
    </div>
  );
}

function VersionBadge({ status }) {
  const isDraft = status?.toLowerCase() === "draft";

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold ${
        isDraft
          ? "bg-amber-50 text-amber-700"
          : "bg-emerald-50 text-emerald-700"
      }`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          isDraft ? "bg-amber-500" : "bg-emerald-500"
        }`}
      />
      {status || "Unknown"}
    </span>
  );
}

export default function AssessmentQuestions() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [assessment, setAssessment] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [skills, setSkills] = useState([]);

  const [assessmentVersionId, setAssessmentVersionId] = useState(null);
  const [versionNumber, setVersionNumber] = useState(null);
  const [versionStatus, setVersionStatus] = useState("");

  const [form, setForm] = useState(emptyForm);
  const [editingQuestionId, setEditingQuestionId] = useState(null);

  const [loading, setLoading] = useState(true);
  const [skillsLoading, setSkillsLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState(null);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [showBankModal, setShowBankModal] = useState(false);
  const [bankQuestions, setBankQuestions] = useState([]);
  const [bankLoading, setBankLoading] = useState(false);
  const [bankSearch, setBankSearch] = useState("");
  const [bankSkillFilter, setBankSkillFilter] = useState("All");
  const [bankDifficultyFilter, setBankDifficultyFilter] = useState("All");
  const [addingBankId, setAddingBankId] = useState(null);

  const [deleteConfirmation, setDeleteConfirmation] = useState(null);

  const isSkillAssessment =
    assessment?.assessmentType?.toLowerCase() === "skill";

  const isDraft = versionStatus?.toLowerCase() === "draft";

  const loadSkills = useCallback(async () => {
    setSkillsLoading(true);

    try {
      const data = await apiRequest("/api/Assessment/skills");
      setSkills(getArrayResponse(data));
    } catch (err) {
      setSkills([]);
      setError(`Unable to load skills: ${err.message}`);
    } finally {
      setSkillsLoading(false);
    }
  }, []);

  const loadPage = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const assessmentData = await apiRequest(`/api/Assessment/${id}`);
      const normalizedAssessment = normalizeAssessment(assessmentData);

      if (!normalizedAssessment) {
        throw new Error("Assessment not found.");
      }

      setAssessment(normalizedAssessment);

      // Reuse an existing Draft or create a new Draft from the published version.
      const draftData = await apiRequest(`/api/Assessment/${id}/draft`, {
        method: "POST",
      });

      const versionId =
        draftData?.assessmentVersionId ??
        draftData?.AssessmentVersionId;

      const draftVersionNumber =
        draftData?.versionNumber ?? draftData?.VersionNumber;

      if (!versionId) {
        throw new Error(
          "The draft version was not returned by the server. Check the CreateDraft API response."
        );
      }

      setAssessmentVersionId(Number(versionId));
      setVersionNumber(draftVersionNumber ?? null);
      setVersionStatus("Draft");

      const questionData = await apiRequest(
        `/api/AssessmentQuestion/assessment/${id}/version/${versionId}`
      );

      setQuestions(getArrayResponse(questionData).map(normalizeQuestion));
    } catch (err) {
      setError(err.message || "Unable to load assessment questions.");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadPage();
  }, [loadPage]);

  useEffect(() => {
    loadSkills();
  }, [loadSkills]);

  useEffect(() => {
    if (!success) return undefined;

    const timer = setTimeout(() => setSuccess(""), 4000);
    return () => clearTimeout(timer);
  }, [success]);

  // Filter Question Bank questions according to assessment type.
  const filteredBankQuestions = useMemo(() => {
    const searchText = bankSearch.trim().toLowerCase();

    return bankQuestions.filter((question) => {
      const alreadyAdded = questions.some(
        (existing) =>
          Number(existing.questionBankId) ===
          Number(question.questionBankId)
      );

      const matchesSearch =
        question.questionText.toLowerCase().includes(searchText) ||
        question.skillName.toLowerCase().includes(searchText);

      // Skill assessment:
      // Only show questions with the exact assigned SkillId.
      //
      // MCQ assessment:
      // Keep all skills available, including General questions.
      const matchesAssessmentSkill = isSkillAssessment
        ? assessment?.skillId != null &&
          question.skillId != null &&
          Number(question.skillId) === Number(assessment.skillId)
        : true;

      // The skill dropdown is used only for MCQ assessments.
      const matchesSkill =
        isSkillAssessment ||
        bankSkillFilter === "All" ||
        String(question.skillId ?? "") === bankSkillFilter;

      const matchesDifficulty =
        bankDifficultyFilter === "All" ||
        question.difficultyLevel === bankDifficultyFilter;

      return (
        question.isActive &&
        !alreadyAdded &&
        matchesAssessmentSkill &&
        matchesSearch &&
        matchesSkill &&
        matchesDifficulty
      );
    });
  }, [
    bankQuestions,
    questions,
    bankSearch,
    bankSkillFilter,
    bankDifficultyFilter,
    isSkillAssessment,
    assessment?.skillId,
  ]);

  function handleChange(event) {
    const { name, value } = event.target;

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  }

  function resetForm() {
    setForm(emptyForm);
    setEditingQuestionId(null);
  }

  function validateForm() {
    if (!form.questionText.trim() || form.questionText.trim().length < 5) {
      return "Please enter a question containing at least 5 characters.";
    }

    if (!form.optionA.trim() || !form.optionB.trim()) {
      return "Options A and B are required.";
    }

    if (!form[`option${form.correctOption}`]?.trim()) {
      return `Please enter Option ${form.correctOption} before marking it as correct.`;
    }

    if (
      isSkillAssessment &&
      (assessment?.skillId == null || Number(assessment.skillId) <= 0)
    ) {
      return "This Skill assessment does not have an assigned skill.";
    }

    if (
      !isSkillAssessment &&
      form.skillId &&
      !skills.some(
        (skill) => Number(getSkillId(skill)) === Number(form.skillId)
      )
    ) {
      return "Please select a valid skill.";
    }

    return "";
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setSuccess("");

    if (!isDraft) {
      setError("Only Draft assessment versions can be edited.");
      return;
    }

    const validationMessage = validateForm();

    if (validationMessage) {
      setError(validationMessage);
      return;
    }

    if (!assessmentVersionId) {
      setError("Assessment version is missing. Please reload the page.");
      return;
    }

    const payload = {
      assessmentVersionId: Number(assessmentVersionId),
      skillId: isSkillAssessment
        ? null
        : form.skillId
          ? Number(form.skillId)
          : null,
      questionText: form.questionText.trim(),
      optionA: form.optionA.trim(),
      optionB: form.optionB.trim(),
      optionC: form.optionC.trim() || null,
      optionD: form.optionD.trim() || null,
      correctOption: form.correctOption,
    };

    try {
      setSaving(true);

      if (editingQuestionId) {
        const { assessmentVersionId: ignoredVersionId, ...updatePayload } =
          payload;

        await apiRequest(
          `/api/AssessmentQuestion/${editingQuestionId}`,
          {
            method: "PUT",
            body: JSON.stringify(updatePayload),
          }
        );

        setSuccess("Question updated successfully.");
      } else {
        await apiRequest("/api/AssessmentQuestion", {
          method: "POST",
          body: JSON.stringify(payload),
        });

        setSuccess("Question added to this draft successfully.");
      }

      resetForm();
      await reloadQuestions();
    } catch (err) {
      setError(err.message || "Unable to save question.");
    } finally {
      setSaving(false);
    }
  }

  async function reloadQuestions() {
    if (!assessmentVersionId) return;

    const data = await apiRequest(
      `/api/AssessmentQuestion/assessment/${id}/version/${assessmentVersionId}`
    );

    setQuestions(getArrayResponse(data).map(normalizeQuestion));
  }

  function handleEdit(question) {
    if (!isDraft) {
      setError("Only Draft assessment versions can be edited.");
      return;
    }

    setEditingQuestionId(question.questionId);

    setForm({
      skillId: question.skillId ?? "",
      questionText: question.questionText ?? "",
      optionA: question.optionA ?? "",
      optionB: question.optionB ?? "",
      optionC: question.optionC ?? "",
      optionD: question.optionD ?? "",
      correctOption: question.correctOption ?? "A",
    });

    setError("");
    setSuccess("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function confirmDelete() {
    if (!deleteConfirmation || deletingId) return;

    const questionId = deleteConfirmation.questionId;

    setDeletingId(questionId);
    setError("");
    setSuccess("");

    try {
      await apiRequest(`/api/AssessmentQuestion/${questionId}`, {
        method: "DELETE",
      });

      setQuestions((previous) =>
        previous.filter((question) => question.questionId !== questionId)
      );

      if (editingQuestionId === questionId) {
        resetForm();
      }

      setDeleteConfirmation(null);
      setSuccess("Question removed from this draft successfully.");
    } catch (err) {
      setError(err.message || "Unable to delete question.");
    } finally {
      setDeletingId(null);
    }
  }

  async function openQuestionBank() {
    setShowBankModal(true);
    setBankLoading(true);
    setBankSearch("");
    setBankSkillFilter("All");
    setBankDifficultyFilter("All");
    setError("");

    try {
      const data = await apiRequest("/api/QuestionBank");
      setBankQuestions(
        getArrayResponse(data).map(normalizeBankQuestion)
      );
    } catch (err) {
      setError(err.message || "Unable to load Question Bank.");
      setShowBankModal(false);
    } finally {
      setBankLoading(false);
    }
  }

  async function addFromQuestionBank(question) {
    if (!assessmentVersionId || !isDraft) {
      setError("A Draft version is required to add questions.");
      return;
    }

    // Extra frontend protection for Skill assessments.
    if (
      isSkillAssessment &&
      (
        assessment?.skillId == null ||
        question.skillId == null ||
        Number(question.skillId) !== Number(assessment.skillId)
      )
    ) {
      setError(
        "Only questions belonging to this assessment's assigned skill can be added."
      );
      return;
    }

    setAddingBankId(question.questionBankId);
    setError("");
    setSuccess("");

    try {
      await apiRequest("/api/AssessmentQuestion/from-bank", {
        method: "POST",
        body: JSON.stringify({
          assessmentVersionId: Number(assessmentVersionId),
          questionBankId: Number(question.questionBankId),
        }),
      });

      await reloadQuestions();

      setSuccess("Question copied from Question Bank successfully.");
    } catch (err) {
      setError(err.message || "Unable to add Question Bank question.");
    } finally {
      setAddingBankId(null);
    }
  }

  if (loading) {
    return (
      <DashboardLayout role="Admin" title="Manage Assessment Questions">
        <div className="flex min-h-80 items-center justify-center gap-3 text-slate-500">
          <RefreshCw className="animate-spin text-indigo-600" size={20} />
          Loading assessment and preparing its draft version...
        </div>
      </DashboardLayout>
    );
  }

  if (!assessment) {
    return (
      <DashboardLayout role="Admin" title="Manage Assessment Questions">
        <div className="mx-auto max-w-3xl rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <AlertCircle className="mx-auto mb-3 text-rose-500" size={34} />
          <h2 className="text-lg font-bold text-slate-800">
            Assessment could not be loaded
          </h2>
          <p className="mt-2 text-sm text-slate-500">
            {error || "Please try again."}
          </p>
          <div className="mt-5 flex justify-center gap-3">
            <button
              type="button"
              onClick={loadPage}
              className="rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              Try Again
            </button>
            <button
              type="button"
              onClick={() => navigate("/admin/assessments")}
              className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50"
            >
              Back to Assessments
            </button>
          </div>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout role="Admin" title="Manage Assessment Questions">
      <main className="min-h-full bg-[#F6F8FC] px-1 pb-10">
        <div className="mb-6">
          <button
            type="button"
            onClick={() => navigate("/admin/assessments")}
            className="mb-5 inline-flex items-center gap-2 text-sm font-semibold text-indigo-600 transition hover:text-indigo-800"
          >
            <ArrowLeft size={17} />
            Back to Assessments
          </button>

          <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#17233F] to-[#293B60] p-6 text-white shadow-sm sm:p-8">
            <div className="relative z-10 flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
              <div>
                <div className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-indigo-200">
                  <ClipboardList size={15} />
                  Assessment Builder
                </div>
                <h1 className="text-2xl font-bold sm:text-3xl">
                  {assessment.assessmentName}
                </h1>
                <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-200">
                  {assessment.description ||
                    "Manage the questions included in this assessment version."}
                </p>
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold text-white">
                    {assessment.assessmentType} Assessment
                  </span>
                  {assessment.skillName && (
                    <span className="rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold text-white">
                      {assessment.skillName}
                    </span>
                  )}
                  <VersionBadge status={versionStatus} />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:min-w-[250px]">
                <div className="rounded-xl border border-white/10 bg-white/10 p-4">
                  <p className="text-xs font-medium text-slate-300">
                    Working version
                  </p>
                  <p className="mt-1 text-2xl font-bold">
                    {versionNumber ? `v${versionNumber}` : "—"}
                  </p>
                </div>
                <div className="rounded-xl border border-white/10 bg-white/10 p-4">
                  <p className="text-xs font-medium text-slate-300">
                    Questions
                  </p>
                  <p className="mt-1 text-2xl font-bold">
                    {questions.length}
                  </p>
                </div>
              </div>
            </div>
            <div className="pointer-events-none absolute -right-10 -top-16 h-64 w-64 rounded-full border-[35px] border-white/5" />
          </div>
        </div>

        {error && (
          <AlertMessage onClose={() => setError("")}>
            {error}
          </AlertMessage>
        )}

        {success && (
          <AlertMessage
            type="success"
            onClose={() => setSuccess("")}
          >
            {success}
          </AlertMessage>
        )}

        {!isDraft && (
          <div className="mb-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
            This version is not a Draft. Create a new draft version before
            changing its questions.
          </div>
        )}

        <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="rounded-xl bg-indigo-50 p-3 text-indigo-600">
                <FileQuestion size={21} />
              </div>
              <div>
                <p className="text-sm text-slate-500">Questions in draft</p>
                <p className="text-2xl font-bold text-[#17233F]">
                  {questions.length}
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="rounded-xl bg-violet-50 p-3 text-violet-600">
                <Clock size={21} />
              </div>
              <div>
                <p className="text-sm text-slate-500">Duration</p>
                <p className="text-2xl font-bold text-[#17233F]">
                  {assessment.durationMinutes
                    ? `${assessment.durationMinutes} min`
                    : "Not set"}
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="rounded-xl bg-emerald-50 p-3 text-emerald-600">
                <CheckCircle2 size={21} />
              </div>
              <div>
                <p className="text-sm text-slate-500">Passing percentage</p>
                <p className="text-2xl font-bold text-[#17233F]">
                  {assessment.passingPercentage != null
                    ? `${assessment.passingPercentage}%`
                    : "Not set"}
                </p>
              </div>
            </div>
          </div>
        </div>

        <section className="mb-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-100 px-6 py-5">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div>
                <h2 className="text-lg font-bold text-[#17233F]">
                  {editingQuestionId ? "Edit question" : "Create a question"}
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Add a new multiple-choice question to Draft Version{" "}
                  {versionNumber ?? ""}.
                </p>
              </div>

              <button
                type="button"
                onClick={openQuestionBank}
                disabled={!isDraft}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2.5 text-sm font-semibold text-indigo-700 transition hover:bg-indigo-100 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Library size={17} />
                Add from Question Bank
              </button>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5 p-6">
            {isSkillAssessment ? (
              <div className="rounded-xl border border-indigo-100 bg-indigo-50/70 p-4">
                <p className="text-xs font-bold uppercase tracking-wide text-indigo-600">
                  Assessment skill
                </p>
                <p className="mt-1 font-semibold text-[#17233F]">
                  {assessment.skillName || `Skill ID: ${assessment.skillId}`}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Questions in a Skill assessment are automatically associated
                  with this assessment's skill.
                </p>
              </div>
            ) : (
              <div>
                <label
                  htmlFor="skillId"
                  className="mb-2 block text-sm font-bold text-slate-700"
                >
                  Related skill
                  <span className="ml-2 text-xs font-normal text-slate-400">
                    Optional for MCQ assessments
                  </span>
                </label>
                <select
                  id="skillId"
                  name="skillId"
                  value={form.skillId}
                  onChange={handleChange}
                  disabled={skillsLoading}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                >
                  <option value="">General / No specific skill</option>
                  {skills.map((skill) => (
                    <option key={getSkillId(skill)} value={getSkillId(skill)}>
                      {getSkillName(skill)}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label
                htmlFor="questionText"
                className="mb-2 block text-sm font-bold text-slate-700"
              >
                Question
                <span className="ml-1 text-rose-500">*</span>
              </label>
              <textarea
                id="questionText"
                name="questionText"
                value={form.questionText}
                onChange={handleChange}
                required
                minLength={5}
                maxLength={1000}
                rows={4}
                placeholder="Write your question here..."
                className="w-full resize-y rounded-xl border border-slate-200 px-4 py-3 text-sm leading-6 outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
              />
              <p className="mt-1 text-right text-xs text-slate-400">
                {form.questionText.length}/1000 characters
              </p>
            </div>

            <div>
              <div className="mb-3">
                <h3 className="text-sm font-bold text-slate-700">
                  Answer options
                </h3>
                <p className="mt-1 text-xs text-slate-500">
                  Add at least two options and mark the correct answer.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {["A", "B", "C", "D"].map((option) => (
                  <OptionCard
                    key={option}
                    option={option}
                    value={form[`option${option}`]}
                    correct={form.correctOption === option}
                    onChange={handleChange}
                    onSelectCorrect={(selected) =>
                      setForm((previous) => ({
                        ...previous,
                        correctOption: selected,
                      }))
                    }
                  />
                ))}
              </div>
            </div>

            <div className="flex flex-col-reverse gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs text-slate-400">
                * Required fields
              </p>

              <div className="flex flex-col gap-2 sm:flex-row">
                {editingQuestionId && (
                  <button
                    type="button"
                    onClick={resetForm}
                    className="rounded-xl border border-slate-200 px-5 py-3 text-sm font-semibold text-slate-600 hover:bg-slate-50"
                  >
                    Cancel edit
                  </button>
                )}

                <button
                  type="submit"
                  disabled={saving || !isDraft}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {saving ? (
                    <RefreshCw size={17} className="animate-spin" />
                  ) : (
                    <Save size={17} />
                  )}
                  {saving
                    ? "Saving..."
                    : editingQuestionId
                      ? "Update Question"
                      : "Save Question"}
                </button>
              </div>
            </div>
          </form>
        </section>

        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-6 py-5">
            <div>
              <h2 className="text-lg font-bold text-[#17233F]">
                Questions in this version
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                These questions belong to Draft Version {versionNumber ?? ""}.
              </p>
            </div>
            <span className="rounded-full bg-indigo-50 px-3 py-1.5 text-sm font-bold text-indigo-700">
              {questions.length} Questions
            </span>
          </div>

          {questions.length === 0 ? (
            <div className="px-6 py-14 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
                <FileQuestion size={27} />
              </div>
              <h3 className="mt-4 font-bold text-slate-700">
                No questions added yet
              </h3>
              <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-500">
                Add questions directly or select reusable questions from the
                Question Bank.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {questions.map((question, index) => (
                <article
                  key={question.questionId}
                  className="p-5 transition hover:bg-slate-50/60 sm:p-6"
                >
                  <div className="flex flex-col gap-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-start gap-3">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-sm font-bold text-indigo-700">
                          {index + 1}
                        </span>

                        <div className="min-w-0">
                          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                            Question {index + 1}
                            {question.questionBankId && (
                              <span className="ml-2 rounded-full bg-violet-50 px-2 py-1 normal-case text-violet-700">
                                From Question Bank
                              </span>
                            )}
                          </p>

                          {question.skillName && (
                            <p className="mt-1 text-xs font-medium text-indigo-600">
                              {question.skillName}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex shrink-0 gap-2">
                        <button
                          type="button"
                          onClick={() => handleEdit(question)}
                          disabled={!isDraft}
                          title="Edit question"
                          className="rounded-lg border border-slate-200 p-2.5 text-indigo-600 transition hover:border-indigo-200 hover:bg-indigo-50 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <Pencil size={16} />
                        </button>

                        <button
                          type="button"
                          onClick={() => setDeleteConfirmation(question)}
                          disabled={!isDraft}
                          title="Remove question"
                          className="rounded-lg border border-slate-200 p-2.5 text-rose-600 transition hover:border-rose-200 hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </div>

                    <p className="whitespace-pre-wrap break-words pl-12 text-sm font-semibold leading-7 text-[#17233F]">
                      {question.questionText}
                    </p>

                    <div className="grid grid-cols-1 gap-3 pl-0 sm:grid-cols-2 sm:pl-12">
                      {["A", "B", "C", "D"].map((option) => {
                        const value = question[`option${option}`];
                        if (!value) return null;

                        const correct = question.correctOption === option;

                        return (
                          <div
                            key={option}
                            className={`flex items-start gap-3 rounded-xl border p-3 text-sm ${
                              correct
                                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                                : "border-slate-200 bg-white text-slate-600"
                            }`}
                          >
                            <span
                              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-bold ${
                                correct
                                  ? "bg-emerald-600 text-white"
                                  : "bg-slate-100 text-slate-600"
                              }`}
                            >
                              {option}
                            </span>

                            <span className="flex-1 break-words pt-1">
                              {value}
                            </span>

                            {correct && (
                              <CheckCircle2
                                size={17}
                                className="mt-1 shrink-0 text-emerald-600"
                              />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        {showBankModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-3 backdrop-blur-sm sm:p-5">
            <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
              <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 sm:px-6">
                <div>
                  <h2 className="text-xl font-bold text-[#17233F]">
                    Add from Question Bank
                  </h2>
                  <p className="mt-1 text-sm text-slate-500">
                    Select an active question to copy into this draft version.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowBankModal(false)}
                  className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                >
                  <X size={20} />
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3 border-b border-slate-100 bg-slate-50/70 p-4 md:grid-cols-3">
                <div className="relative">
                  <Search
                    size={17}
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                  />
                  <input
                    value={bankSearch}
                    onChange={(e) => setBankSearch(e.target.value)}
                    placeholder="Search questions..."
                    className="w-full rounded-xl border border-slate-200 bg-white py-3 pl-10 pr-3 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                  />
                </div>

                {isSkillAssessment ? (
                  <div className="flex items-center gap-2 rounded-xl border border-indigo-100 bg-indigo-50 px-4 py-3">
                    <Layers size={17} className="shrink-0 text-indigo-600" />
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-indigo-500">
                        Assessment skill
                      </p>
                      <p className="truncate text-sm font-semibold text-indigo-800">
                        {assessment.skillName ||
                          `Skill ID: ${assessment.skillId}`}
                      </p>
                    </div>
                  </div>
                ) : (
                  <select
                    value={bankSkillFilter}
                    onChange={(e) => setBankSkillFilter(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                  >
                    <option value="All">All skills</option>
                    {skills.map((skill) => (
                      <option key={getSkillId(skill)} value={getSkillId(skill)}>
                        {getSkillName(skill)}
                      </option>
                    ))}
                  </select>
                )}

                <select
                  value={bankDifficultyFilter}
                  onChange={(e) => setBankDifficultyFilter(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                >
                  <option value="All">All difficulty levels</option>
                  {[
                    "Beginner",
                    "Basic",
                    "Intermediate",
                    "Advanced",
                    "Expert",
                    "Master",
                  ].map((difficulty) => (
                    <option key={difficulty} value={difficulty}>
                      {difficulty}
                    </option>
                  ))}
                </select>
              </div>

              {isSkillAssessment && (
                <div className="border-b border-indigo-100 bg-indigo-50/60 px-5 py-3 text-xs text-indigo-700">
                  <ShieldCheck size={15} className="mr-1.5 inline" />
                  Only active questions belonging to{" "}
                  <strong>
                    {assessment.skillName || "this assessment's assigned skill"}
                  </strong>{" "}
                  are shown.
                </div>
              )}

              <div className="min-h-0 flex-1 overflow-y-auto">
                {bankLoading ? (
                  <div className="flex min-h-60 items-center justify-center gap-3 text-slate-500">
                    <Loader2
                      size={20}
                      className="animate-spin text-indigo-600"
                    />
                    Loading Question Bank...
                  </div>
                ) : filteredBankQuestions.length === 0 ? (
                  <div className="px-6 py-14 text-center">
                    <Library
                      size={34}
                      className="mx-auto mb-3 text-slate-300"
                    />
                    <h3 className="font-bold text-slate-700">
                      No available questions found
                    </h3>
                    <p className="mt-2 text-sm text-slate-500">
                      {isSkillAssessment
                        ? "There are no active, unused Question Bank questions for this assessment's assigned skill."
                        : "There are no active, matching questions left to add."}
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {filteredBankQuestions.map((question) => (
                      <article
                        key={question.questionBankId}
                        className="flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center"
                      >
                        <div className="min-w-0">
                          <div className="mb-2 flex flex-wrap items-center gap-2">
                            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">
                              {question.skillName}
                            </span>
                            <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700">
                              {question.difficultyLevel}
                            </span>
                          </div>

                          <p className="text-sm font-semibold leading-6 text-[#17233F]">
                            {question.questionText}
                          </p>

                          <div className="mt-2 grid grid-cols-1 gap-x-4 gap-y-1 text-xs text-slate-500 sm:grid-cols-2">
                            <span>A. {question.optionA}</span>
                            <span>B. {question.optionB}</span>
                            {question.optionC && (
                              <span>C. {question.optionC}</span>
                            )}
                            {question.optionD && (
                              <span>D. {question.optionD}</span>
                            )}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => addFromQuestionBank(question)}
                          disabled={addingBankId === question.questionBankId}
                          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          {addingBankId === question.questionBankId ? (
                            <RefreshCw size={16} className="animate-spin" />
                          ) : (
                            <Plus size={16} />
                          )}
                          {addingBankId === question.questionBankId
                            ? "Adding..."
                            : "Add question"}
                        </button>
                      </article>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/70 px-5 py-4">
                <p className="text-xs text-slate-500">
                  {filteredBankQuestions.length} available question(s)
                </p>
                <button
                  type="button"
                  onClick={() => setShowBankModal(false)}
                  className="rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        )}

        {deleteConfirmation && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-sm">
            <div className="w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl">
              <div className="p-6">
                <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
                  <AlertTriangle size={23} />
                </div>

                <h2 className="text-lg font-bold text-[#17233F]">
                  Remove this question?
                </h2>
                <p className="mt-2 text-sm leading-6 text-slate-500">
                  This removes the question from this Draft version. It does
                  not delete the original Question Bank record.
                </p>

                <div className="mt-4 rounded-xl bg-slate-50 p-3">
                  <p className="line-clamp-3 text-sm font-medium text-slate-700">
                    {deleteConfirmation.questionText}
                  </p>
                </div>

                <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
                  <button
                    type="button"
                    onClick={() => setDeleteConfirmation(null)}
                    disabled={deletingId != null}
                    className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={confirmDelete}
                    disabled={deletingId != null}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-rose-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
                  >
                    {deletingId != null && (
                      <RefreshCw size={16} className="animate-spin" />
                    )}
                    {deletingId != null ? "Removing..." : "Yes, remove"}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </DashboardLayout>
  );
}
