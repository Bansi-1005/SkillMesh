import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";

import {
  ClipboardCheck,
  Plus,
  Search,
  Pencil,
  Power,
  RefreshCw,
  X,
  Clock,
  Award,
  FileText,
  AlertCircle,
  CheckCircle2,
  Layers,
  BookOpen,
  CalendarDays,
  ShieldCheck,
  Info,
  Eye,
  Send,
  FilePlus2,
  Trash2,
} from "lucide-react";

import DashboardLayout from "../../components/DashboardLayout";

const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || "http://localhost:5182"
).replace(/\/+$/, "");

const emptyForm = {
  assessmentName: "",
  description: "",
  assessmentType: "Skill",
  skillId: "",
  skillLevelId: "",
  durationMinutes: "",
  passingPercentage: "",
  maxAttempts: 3,
  retakeWaitDays: 7,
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

  if (response.status === 401) {
    throw new Error("Your session may have expired. Please sign in again.");
  }

  if (response.status === 403) {
    throw new Error("You do not have permission to manage assessments.");
  }

  const responseText = await response.text();

  let data = null;

  try {
    data = responseText ? JSON.parse(responseText) : null;
  } catch {
    data = responseText;
  }

  if (!response.ok) {
    const message =
      data?.message ||
      data?.Message ||
      data?.title ||
      (typeof data === "string" ? data : "") ||
      `Request failed with status ${response.status}.`;

    throw new Error(message);
  }

  return data;
}

// ==========================================================
// DATE FORMAT
// ==========================================================

function formatDate(value) {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

// ==========================================================
// STAT CARD
// ==========================================================

function StatCard({ title, value, icon: Icon, tone, description }) {
  return (
    <div className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition duration-200 hover:-translate-y-0.5 hover:shadow-md">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium text-slate-500">{title}</p>

          <p className="mt-2 text-3xl font-bold tracking-tight text-[#17233F]">
            {value}
          </p>

          {description && (
            <p className="mt-1 text-xs text-slate-400">{description}</p>
          )}
        </div>

        <div className={`shrink-0 rounded-xl p-3 ${tone}`}>
          <Icon size={22} />
        </div>
      </div>
    </div>
  );
}

// ==========================================================
// VERSION BADGE
// ==========================================================

function VersionBadge({ status }) {
  const styles = {
    Draft: "border-amber-200 bg-amber-50 text-amber-700",
    Published: "border-emerald-200 bg-emerald-50 text-emerald-700",
    Archived: "border-slate-200 bg-slate-100 text-slate-600",
  };

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-semibold ${
        styles[status] || "border-slate-200 bg-slate-100 text-slate-600"
      }`}
    >
      {status || "Not created"}
    </span>
  );
}

// ==========================================================
// COMPACT ACTIVE / INACTIVE TOGGLE
// ==========================================================

function ActiveToggle({ isActive, disabled, onClick }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={isActive}
      aria-label={isActive ? "Deactivate assessment" : "Activate assessment"}
      title={isActive ? "Deactivate assessment" : "Activate assessment"}
      disabled={disabled}
      onClick={onClick}
      className="inline-flex items-center gap-2 rounded-lg px-1.5 py-2 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
    >
      <span
        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors duration-200 ${
          isActive ? "bg-emerald-500" : "bg-slate-300"
        }`}
      >
        <span
          className={`absolute left-0.5 h-4 w-4 rounded-full bg-white shadow-sm transition-transform duration-200 ${
            isActive ? "translate-x-4" : "translate-x-0"
          }`}
        />
      </span>

      <span
        className={`whitespace-nowrap text-xs font-semibold ${
          isActive ? "text-emerald-700" : "text-slate-500"
        }`}
      >
        {isActive ? "Active" : "Inactive"}
      </span>
    </button>
  );
}

// ==========================================================
// STATUS CONFIRMATION MODAL
// ==========================================================

function StatusConfirmModal({
  assessment,
  updating,
  onCancel,
  onConfirm,
}) {
  if (!assessment) return null;

  const isCurrentlyActive = Boolean(assessment.isActive);
  const action = isCurrentlyActive ? "deactivate" : "activate";

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center overflow-y-auto bg-slate-950/50 p-4 backdrop-blur-[2px]"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !updating) {
          onCancel();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="status-modal-title"
        className="my-auto w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
      >
        <div className="flex items-start justify-between border-b border-slate-100 px-6 py-5">
          <div className="flex items-center gap-3">
            <div
              className={`rounded-xl p-3 ${
                isCurrentlyActive
                  ? "bg-amber-50 text-amber-600"
                  : "bg-emerald-50 text-emerald-600"
              }`}
            >
              <Power size={21} />
            </div>

            <div>
              <h2
                id="status-modal-title"
                className="text-lg font-bold text-[#17233F]"
              >
                {isCurrentlyActive
                  ? "Deactivate Assessment"
                  : "Activate Assessment"}
              </h2>

              <p className="mt-1 text-xs text-slate-500">
                Confirm your action
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onCancel}
            disabled={updating}
            className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50"
            aria-label="Close"
          >
            <X size={19} />
          </button>
        </div>

        <div className="px-6 py-6">
          <p className="text-sm leading-6 text-slate-600">
            Are you sure you want to{" "}
            <strong className="text-[#17233F]">{action}</strong> this
            assessment?
          </p>

          <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <p className="font-semibold text-[#17233F]">
              {assessment.assessmentName}
            </p>

            <p className="mt-1 text-xs text-slate-500">
              {assessment.assessmentType === "Skill"
                ? assessment.skillName || "Skill Assessment"
                : "Overall MCQ Assessment"}
            </p>
          </div>

          <div className="mt-4 flex items-start gap-2 rounded-xl bg-blue-50 p-3 text-xs leading-5 text-blue-700">
            <Info size={16} className="mt-0.5 shrink-0" />

            <p>
              {isCurrentlyActive
                ? "Inactive assessments will not be available for new learner assessment activity."
                : "This assessment will become available for use again, subject to its version and question configuration."}
            </p>
          </div>
        </div>

        <div className="flex flex-col-reverse gap-3 border-t border-slate-100 bg-slate-50/70 px-6 py-4 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onCancel}
            disabled={updating}
            className="rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 disabled:opacity-50"
          >
            Cancel
          </button>

          <button
            type="button"
            onClick={onConfirm}
            disabled={updating}
            className={`inline-flex items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition disabled:cursor-not-allowed disabled:opacity-60 ${
              isCurrentlyActive
                ? "bg-amber-600 hover:bg-amber-700"
                : "bg-emerald-600 hover:bg-emerald-700"
            }`}
          >
            {updating && <RefreshCw size={15} className="animate-spin" />}

            {updating
              ? "Please wait..."
              : isCurrentlyActive
                ? "Yes, Deactivate"
                : "Yes, Activate"}
          </button>
        </div>
      </div>
    </div>
  );
}

// ==========================================================
// VERSION ACTION CONFIRMATION MODAL
// Publish / Create draft / Discard draft
// ==========================================================

function VersionActionModal({
  action,
  working,
  error,
  onCancel,
  onConfirm,
}) {
  if (!action) return null;

  const { type, assessment } = action;

  const draftNumber = assessment.versionNumber;
  const liveNumber = assessment.publishedVersionNumber;
  const nextNumber = (assessment.versionNumber ?? 0) + 1;

  const noQuestions = (assessment.questionCount ?? 0) === 0;
  const noPassingMark = assessment.passingPercentage == null;

  const blockPublish =
    type === "publish" && (noQuestions || noPassingMark);

  const config = {
    publish: {
      title: `Publish Version ${draftNumber}`,
      icon: Send,
      iconTone: "bg-emerald-50 text-emerald-600",
      confirmLabel: "Yes, Publish",
      confirmTone: "bg-emerald-600 hover:bg-emerald-700",
      points: [
        `Version ${draftNumber} becomes the live version that learners use.`,
        liveNumber
          ? `Version ${liveNumber} will be archived. Learner attempts already made on it keep their original scores.`
          : "This is the first time this assessment goes live.",
        "Published versions cannot be edited. Later changes will be saved in a new draft.",
      ],
    },
    draft: {
      title: "Create Draft Version",
      icon: FilePlus2,
      iconTone: "bg-indigo-50 text-indigo-600",
      confirmLabel: "Yes, Create Draft",
      confirmTone: "bg-indigo-600 hover:bg-indigo-700",
      points: [
        `Version ${nextNumber} will be created as a draft, copying the settings and all ${
          assessment.questionCount ?? 0
        } question(s) of Version ${liveNumber ?? draftNumber}.`,
        `Learners keep using Version ${
          liveNumber ?? draftNumber
        } until you publish the new version.`,
      ],
    },
    discard: {
      title: `Discard Draft Version ${draftNumber}`,
      icon: Trash2,
      iconTone: "bg-rose-50 text-rose-600",
      confirmLabel: "Yes, Discard Draft",
      confirmTone: "bg-rose-600 hover:bg-rose-700",
      points: [
        `Draft Version ${draftNumber} and its ${
          assessment.questionCount ?? 0
        } question(s) will be permanently deleted.`,
        `The live Version ${liveNumber} is not changed.`,
      ],
    },
  }[type];

  const Icon = config.icon;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center overflow-y-auto bg-slate-950/50 p-4 backdrop-blur-[2px]"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !working) {
          onCancel();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="version-action-title"
        className="my-auto w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
      >
        <div className="flex items-start justify-between border-b border-slate-100 px-6 py-5">
          <div className="flex items-center gap-3">
            <div className={`rounded-xl p-3 ${config.iconTone}`}>
              <Icon size={21} />
            </div>

            <div>
              <h2
                id="version-action-title"
                className="text-lg font-bold text-[#17233F]"
              >
                {config.title}
              </h2>

              <p className="mt-1 text-xs text-slate-500">
                Confirm your action
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onCancel}
            disabled={working}
            className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50"
            aria-label="Close"
          >
            <X size={19} />
          </button>
        </div>

        <div className="space-y-4 px-6 py-6">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <p className="font-semibold text-[#17233F]">
              {assessment.assessmentName}
            </p>

            <p className="mt-1 text-xs text-slate-500">
              {assessment.assessmentType === "Skill"
                ? assessment.skillName || "Skill Assessment"
                : "Overall MCQ Assessment"}
            </p>
          </div>

          <ul className="space-y-2 text-sm leading-6 text-slate-600">
            {config.points.map((point) => (
              <li key={point} className="flex items-start gap-2">
                <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-slate-400" />
                <span>{point}</span>
              </li>
            ))}
          </ul>

          {type === "publish" && noQuestions && (
            <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-800">
              <AlertCircle size={16} className="mt-0.5 shrink-0" />
              <p>
                This draft has no questions yet. Add at least one question
                using Manage Questions before publishing.
              </p>
            </div>
          )}

          {type === "publish" && !noQuestions && noPassingMark && (
            <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-800">
              <AlertCircle size={16} className="mt-0.5 shrink-0" />
              <p>
                Set a passing percentage (use Edit) before publishing.
              </p>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700"
            >
              <AlertCircle size={16} className="mt-0.5 shrink-0" />
              <p>{error}</p>
            </div>
          )}
        </div>

        <div className="flex flex-col-reverse gap-3 border-t border-slate-100 bg-slate-50/70 px-6 py-4 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onCancel}
            disabled={working}
            className="rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 disabled:opacity-50"
          >
            Cancel
          </button>

          <button
            type="button"
            onClick={onConfirm}
            disabled={working || blockPublish}
            className={`inline-flex items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition disabled:cursor-not-allowed disabled:opacity-60 ${config.confirmTone}`}
          >
            {working && <RefreshCw size={15} className="animate-spin" />}

            {working ? "Please wait..." : config.confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

// ==========================================================
// ASSESSMENT DETAILS MODAL
// Retake policy is displayed here, not in the table.
// ==========================================================

function AssessmentDetailsModal({ assessment, onClose, onEdit }) {
  if (!assessment) return null;

  const details = [
    {
      label: "Assessment Type",
      value:
        assessment.assessmentType === "Skill"
          ? "Skill Assessment"
          : "Overall MCQ Assessment",
    },
    {
      label: "Skill",
      value:
        assessment.assessmentType === "Skill"
          ? assessment.skillName || "Skill not found"
          : "Multiple skills",
    },
    {
      label: "Duration",
      value: assessment.durationMinutes
        ? `${assessment.durationMinutes} minutes`
        : "Not set",
    },
    {
      label: "Passing Percentage",
      value:
        assessment.passingPercentage != null
          ? `${assessment.passingPercentage}%`
          : "Not set",
    },
    {
      label: "Maximum Attempts",
      value: `${assessment.maxAttempts ?? 3} attempts`,
    },
    {
      label: "Retake Waiting Period",
      value: `${assessment.retakeWaitDays ?? 7} days`,
    },
    {
      label: "Total Questions",
      value: assessment.questionCount ?? 0,
    },
    {
      label: "Created Date",
      value: formatDate(assessment.createdAt),
    },
  ];

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center overflow-y-auto bg-slate-950/50 p-4 backdrop-blur-[2px]"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="assessment-details-title"
        className="my-auto w-full max-w-2xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
      >
        <div className="flex items-start justify-between border-b border-slate-100 px-6 py-5">
          <div className="flex items-start gap-3">
            <div className="rounded-xl bg-indigo-50 p-3 text-indigo-600">
              <FileText size={21} />
            </div>

            <div>
              <h2
                id="assessment-details-title"
                className="text-lg font-bold text-[#17233F]"
              >
                Assessment Details
              </h2>

              <p className="mt-1 text-sm text-slate-500">
                View assessment configuration and retake policy.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close details"
          >
            <X size={19} />
          </button>
        </div>

        <div className="max-h-[70vh] space-y-5 overflow-y-auto p-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Assessment Name
            </p>

            <h3 className="mt-1 text-xl font-bold text-[#17233F]">
              {assessment.assessmentName}
            </h3>

            <p className="mt-2 text-sm leading-6 text-slate-500">
              {assessment.description || "No description added."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                assessment.assessmentType === "Skill"
                  ? "bg-violet-50 text-violet-700"
                  : "bg-blue-50 text-blue-700"
              }`}
            >
              {assessment.assessmentType === "Skill"
                ? "Skill Assessment"
                : "Overall MCQ Assessment"}
            </span>

            <VersionBadge status={assessment.versionStatus} />

            <span
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                assessment.isActive
                  ? "bg-emerald-50 text-emerald-700"
                  : "bg-slate-100 text-slate-600"
              }`}
            >
              {assessment.isActive ? "Active" : "Inactive"}
            </span>
          </div>

          <div className="rounded-xl border border-slate-200 p-4">
            <div className="mb-4 flex items-center gap-2">
              <ShieldCheck size={18} className="text-indigo-600" />

              <h3 className="font-semibold text-[#17233F]">
                Assessment Configuration
              </h3>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {details.map((item) => (
                <div
                  key={item.label}
                  className="rounded-lg bg-slate-50 p-3"
                >
                  <p className="text-xs font-medium text-slate-400">
                    {item.label}
                  </p>

                  <p className="mt-1 text-sm font-semibold text-slate-700">
                    {item.value}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-indigo-100 bg-indigo-50/70 p-4">
            <div className="flex items-center gap-2">
              <RefreshCw size={18} className="text-indigo-600" />

              <h3 className="font-semibold text-[#17233F]">Retake Policy</h3>
            </div>

            <p className="mt-2 text-sm leading-6 text-slate-600">
              Learners can attempt this assessment up to{" "}
              <strong className="text-[#17233F]">
                {assessment.maxAttempts ?? 3} times
              </strong>
              . The waiting period before another attempt is{" "}
              <strong className="text-[#17233F]">
                {assessment.retakeWaitDays ?? 7} days
              </strong>
              .
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 p-4">
            <p className="text-xs font-medium text-slate-400">
              Versions
            </p>

            <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-lg bg-slate-50 p-3">
                <p className="text-xs font-medium text-slate-400">
                  Live for learners
                </p>

                <p className="mt-1 text-sm font-bold text-[#17233F]">
                  {assessment.publishedVersionNumber
                    ? `Version ${assessment.publishedVersionNumber}`
                    : "Not published yet"}
                </p>

                {assessment.publishedAt && (
                  <p className="mt-0.5 text-xs text-slate-500">
                    Since {formatDate(assessment.publishedAt)}
                  </p>
                )}
              </div>

              <div className="rounded-lg bg-slate-50 p-3">
                <p className="text-xs font-medium text-slate-400">
                  Working version
                </p>

                <p className="mt-1 text-sm font-bold text-[#17233F]">
                  {assessment.versionNumber
                    ? `Version ${assessment.versionNumber}`
                    : "No version created"}
                </p>

                <div className="mt-1">
                  <VersionBadge status={assessment.versionStatus} />
                </div>
              </div>
            </div>

            <p className="mt-3 text-xs leading-5 text-slate-500">
              Published versions are never changed. Edits are saved in a
              draft version and replace the live version only when you
              publish, so previous learner attempts keep the score they
              were given.
            </p>
          </div>
        </div>

        <div className="flex flex-col-reverse gap-3 border-t border-slate-100 bg-slate-50/70 px-6 py-4 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-100"
          >
            Close
          </button>

          <button
            type="button"
            onClick={() => onEdit(assessment)}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700"
          >
            <Pencil size={15} />
            Edit Assessment
          </button>
        </div>
      </div>
    </div>
  );
}

// ==========================================================
// CREATE / EDIT ASSESSMENT MODAL
// ==========================================================

function AssessmentModal({
  open,
  editingAssessment,
  skills,
  skillLevels,
  onClose,
  onSave,
  saving,
}) {
  const [form, setForm] = useState(emptyForm);
  const [formError, setFormError] = useState("");

  useEffect(() => {
    if (!open) return;

    if (editingAssessment) {
      setForm({
        assessmentName: editingAssessment.assessmentName || "",
        description: editingAssessment.description || "",
        assessmentType: editingAssessment.assessmentType || "Skill",
        skillId: editingAssessment.skillId?.toString() || "",
        skillLevelId: editingAssessment.skillLevelId?.toString() || "",
        durationMinutes: editingAssessment.durationMinutes ?? "",
        passingPercentage: editingAssessment.passingPercentage ?? "",
        maxAttempts: editingAssessment.maxAttempts ?? 3,
        retakeWaitDays: editingAssessment.retakeWaitDays ?? 7,
      });
    } else {
      setForm({ ...emptyForm });
    }

    setFormError("");
  }, [open, editingAssessment]);

  if (!open) return null;

  function handleChange(event) {
    const { name, value } = event.target;

    setForm((previous) => ({
      ...previous,
      [name]: value,
      ...(name === "assessmentType" && value === "MCQ"
        ? { skillId: "", skillLevelId: "" }
        : {}),
    }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError("");

    if (!form.assessmentName.trim()) {
      setFormError("Please enter an assessment name.");
      return;
    }

    if (form.assessmentType === "Skill" && !form.skillId) {
      setFormError("Please select a skill.");
      return;
    }

    if (form.assessmentType === "Skill" && !form.skillLevelId) {
      setFormError("Please select the skill level this assessment certifies.");
      return;
    }

    const duration =
      form.durationMinutes === "" ? null : Number(form.durationMinutes);

    const passingPercentage =
      form.passingPercentage === ""
        ? null
        : Number(form.passingPercentage);

    const maxAttempts = Number(form.maxAttempts);
    const retakeWaitDays = Number(form.retakeWaitDays);

    if (
      duration !== null &&
      (!Number.isInteger(duration) || duration < 1 || duration > 600)
    ) {
      setFormError("Duration must be between 1 and 600 minutes.");
      return;
    }

    if (
      passingPercentage !== null &&
      (!Number.isFinite(passingPercentage) ||
        passingPercentage < 0 ||
        passingPercentage > 100)
    ) {
      setFormError("Passing percentage must be between 0 and 100.");
      return;
    }

    if (!Number.isInteger(maxAttempts) || maxAttempts < 1) {
      setFormError("Maximum attempts must be at least 1.");
      return;
    }

    if (!Number.isInteger(retakeWaitDays) || retakeWaitDays < 0) {
      setFormError("Retake waiting days cannot be negative.");
      return;
    }

    const commonPayload = {
      assessmentName: form.assessmentName.trim(),
      description: form.description.trim() || null,
      durationMinutes: duration,
      passingPercentage,
      skillLevelId:
        form.assessmentType === "Skill" ? Number(form.skillLevelId) : null,
      maxAttempts,
      retakeWaitDays,
    };

    const payload = editingAssessment
      ? commonPayload
      : {
          ...commonPayload,
          assessmentType: form.assessmentType,
          skillId:
            form.assessmentType === "Skill" ? Number(form.skillId) : null,
        };

    try {
      await onSave(payload);
    } catch (error) {
      setFormError(error.message || "Unable to save assessment.");
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/50 p-4 backdrop-blur-[2px]"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !saving) {
          onClose();
        }
      }}
    >
      <div className="my-auto w-full max-w-2xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-5">
          <div>
            <div className="flex items-center gap-2">
              <div className="rounded-lg bg-indigo-50 p-2 text-indigo-600">
                <ClipboardCheck size={19} />
              </div>

              <h2 className="text-lg font-bold text-[#17233F]">
                {editingAssessment ? "Edit Assessment" : "Create Assessment"}
              </h2>
            </div>

            <p className="mt-2 text-sm text-slate-500">
              {editingAssessment
                ? editingAssessment.versionStatus === "Draft"
                  ? "Changes will be saved in the current draft version."
                  : "Saving creates a new draft copied from the live version. The live version is not changed until you publish."
                : "Create a new assessment with its initial draft version."}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 disabled:opacity-50"
            aria-label="Close modal"
          >
            <X size={20} />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="max-h-[75vh] space-y-5 overflow-y-auto p-6"
        >
          {formError && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
              <AlertCircle size={18} className="mt-0.5 shrink-0" />
              <p>{formError}</p>
            </div>
          )}

          <div>
            <label className="mb-2 block text-sm font-semibold text-slate-700">
              Assessment Name *
            </label>

            <input
              name="assessmentName"
              value={form.assessmentName}
              onChange={handleChange}
              maxLength={200}
              required
              placeholder="Example: Python Fundamentals Assessment"
              className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-semibold text-slate-700">
              Description
            </label>

            <textarea
              name="description"
              value={form.description}
              onChange={handleChange}
              maxLength={500}
              rows={3}
              placeholder="Describe what this assessment covers..."
              className="w-full resize-none rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-semibold text-slate-700">
              Assessment Type *
            </label>

            <select
              name="assessmentType"
              value={form.assessmentType}
              onChange={handleChange}
              disabled={!!editingAssessment}
              className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none transition focus:border-indigo-500 disabled:bg-slate-100 disabled:text-slate-500"
            >
              <option value="Skill">Skill Assessment</option>
              <option value="MCQ">Overall MCQ Assessment</option>
            </select>

            {editingAssessment && (
              <p className="mt-1 text-xs text-slate-400">
                Assessment type cannot be changed after creation.
              </p>
            )}
          </div>

          {form.assessmentType === "Skill" && (
            <div>
              <label className="mb-2 block text-sm font-semibold text-slate-700">
                Select Skill *
              </label>

              <select
                name="skillId"
                value={form.skillId}
                onChange={handleChange}
                disabled={!!editingAssessment}
                required
                className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none transition focus:border-indigo-500 disabled:bg-slate-100 disabled:text-slate-500"
              >
                <option value="">Select a skill</option>

                {skills.map((skill) => (
                  <option key={skill.skillId} value={skill.skillId}>
                    {skill.skillName}
                  </option>
                ))}
              </select>

              {editingAssessment && (
                <p className="mt-1 text-xs text-slate-400">
                  Skill mapping cannot be changed after creation.
                </p>
              )}
            </div>
          )}

          {form.assessmentType === "Skill" && (
            <div>
              <label className="mb-2 block text-sm font-semibold text-slate-700">
                Certifies Skill Level *
              </label>
              <select
                name="skillLevelId"
                value={form.skillLevelId}
                onChange={handleChange}
                required
                className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none transition focus:border-indigo-500"
              >
                <option value="">Select a skill level</option>
                {skillLevels.map((level) => (
                  <option key={level.skillLevelId} value={level.skillLevelId}>
                    {level.levelName}
                  </option>
                ))}
              </select>
              <p className="mt-1 text-xs text-slate-400">
                Passing this assessment verifies this level for the selected skill.
              </p>
            </div>
          )}

          {form.assessmentType === "MCQ" && (
            <div className="rounded-xl border border-indigo-100 bg-indigo-50 p-4">
              <div className="flex items-start gap-2">
                <Info size={18} className="mt-0.5 shrink-0 text-indigo-600" />

                <p className="text-sm leading-6 text-indigo-700">
                  This assessment can contain questions from multiple skills.
                  Individual questions will be associated with their respective
                  skills when you manage the questions.
                </p>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-2 block text-sm font-semibold text-slate-700">
                Duration (minutes)
              </label>

              <input
                type="number"
                name="durationMinutes"
                value={form.durationMinutes}
                onChange={handleChange}
                min="1"
                max="600"
                placeholder="30"
                className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none transition focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="mb-2 block text-sm font-semibold text-slate-700">
                Passing Percentage
              </label>

              <input
                type="number"
                name="passingPercentage"
                value={form.passingPercentage}
                onChange={handleChange}
                min="0"
                max="100"
                step="0.01"
                placeholder="60"
                className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none transition focus:border-indigo-500"
              />
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 p-4">
            <div className="mb-4 flex items-center gap-2">
              <RefreshCw size={18} className="text-indigo-600" />

              <h3 className="font-semibold text-[#17233F]">Retake Policy</h3>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-2 block text-sm font-semibold text-slate-700">
                  Maximum Attempts *
                </label>

                <input
                  type="number"
                  name="maxAttempts"
                  value={form.maxAttempts}
                  onChange={handleChange}
                  min="1"
                  step="1"
                  required
                  className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none transition focus:border-indigo-500"
                />

                <p className="mt-1 text-xs text-slate-400">
                  Default: 3 attempts
                </p>
              </div>

              <div>
                <label className="mb-2 block text-sm font-semibold text-slate-700">
                  Retake Waiting Days *
                </label>

                <input
                  type="number"
                  name="retakeWaitDays"
                  value={form.retakeWaitDays}
                  onChange={handleChange}
                  min="0"
                  step="1"
                  required
                  className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none transition focus:border-indigo-500"
                />

                <p className="mt-1 text-xs text-slate-400">
                  Default: 7 days
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-col-reverse gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="rounded-xl border border-slate-200 px-5 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {saving && <RefreshCw size={15} className="animate-spin" />}

              {saving
                ? "Saving..."
                : editingAssessment
                  ? "Save Draft Changes"
                  : "Create Assessment"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ==========================================================
// MAIN COMPONENT
// ==========================================================

export default function AssessmentManagement() {
  const navigate = useNavigate();

  const [assessments, setAssessments] = useState([]);
  const [skills, setSkills] = useState([]);
  const [skillLevels, setSkillLevels] = useState([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [statusUpdatingId, setStatusUpdatingId] = useState(null);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");

  const [modalOpen, setModalOpen] = useState(false);
  const [editingAssessment, setEditingAssessment] = useState(null);
  const [viewingAssessment, setViewingAssessment] = useState(null);
  const [pendingStatusAssessment, setPendingStatusAssessment] = useState(null);
  const [pendingVersionAction, setPendingVersionAction] = useState(null);
  const [versionActionWorking, setVersionActionWorking] = useState(false);
  const [versionActionError, setVersionActionError] = useState("");

  // ========================================================
  // LOAD ASSESSMENTS
  // ========================================================

  const loadAssessments = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const data = await apiRequest("/api/Assessment");
      setAssessments(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message || "Unable to load assessments.");
    } finally {
      setLoading(false);
    }
  }, []);

  // ========================================================
  // LOAD ACTIVE SKILLS
  // ========================================================

  const loadSkills = useCallback(async () => {
    try {
      const data = await apiRequest("/api/Assessment/skills");
      setSkills(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message || "Unable to load skills.");
    }
  }, []);

  const loadSkillLevels = useCallback(async () => {
    try {
      const data = await apiRequest("/api/Assessment/skill-levels");
      setSkillLevels(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message || "Unable to load skill levels.");
    }
  }, []);

  useEffect(() => {
    loadAssessments();
    loadSkills();
    loadSkillLevels();
  }, [loadAssessments, loadSkills, loadSkillLevels]);

  // ========================================================
  // SEARCH AND FILTER
  // ========================================================

  const filteredAssessments = useMemo(() => {
    return assessments.filter((assessment) => {
      const searchText = [
        assessment.assessmentName,
        assessment.skillName,
        assessment.assessmentType,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      const matchesSearch = searchText.includes(search.toLowerCase().trim());

      const matchesStatus =
        statusFilter === "All" ||
        (statusFilter === "Active" && Boolean(assessment.isActive)) ||
        (statusFilter === "Inactive" && !assessment.isActive) ||
        (statusFilter === "Live" &&
          assessment.publishedVersionNumber != null) ||
        (statusFilter === "Draft" && assessment.versionStatus === "Draft");

      return matchesSearch && matchesStatus;
    });
  }, [assessments, search, statusFilter]);

  // ========================================================
  // STATISTICS
  // ========================================================

  const liveCount = assessments.filter(
    (item) => Boolean(item.isActive) && item.publishedVersionNumber != null
  ).length;

  const activeCount = assessments.filter(
    (item) => Boolean(item.isActive)
  ).length;

  const inactiveCount = assessments.length - activeCount;

  const draftCount = assessments.filter(
    (item) => item.versionStatus === "Draft"
  ).length;

  // ========================================================
  // OPEN CREATE MODAL
  // ========================================================

  function openCreateModal() {
    setEditingAssessment(null);
    setModalOpen(true);
    setError("");
    setSuccess("");
  }

  // ========================================================
  // OPEN EDIT MODAL
  // ========================================================

  function openEditModal(assessment) {
    setViewingAssessment(null);
    setEditingAssessment(assessment);
    setModalOpen(true);
    setError("");
    setSuccess("");
  }

  // ========================================================
  // CREATE / UPDATE
  // ========================================================

  async function handleSave(payload) {
    setSaving(true);
    setError("");

    try {
      if (editingAssessment) {
        const createsNewDraft = editingAssessment.versionStatus !== "Draft";

        await apiRequest(
          `/api/Assessment/${editingAssessment.assessmentId}`,
          {
            method: "PUT",
            body: JSON.stringify(payload),
          }
        );

        setSuccess(
          createsNewDraft
            ? "A new draft version was created from the live version. Publish it when you are ready."
            : "Assessment draft updated successfully."
        );
      } else {
        await apiRequest("/api/Assessment", {
          method: "POST",
          body: JSON.stringify(payload),
        });

        setSuccess("Assessment created successfully as Draft.");
      }

      setModalOpen(false);
      setEditingAssessment(null);

      await loadAssessments();
    } finally {
      setSaving(false);
    }
  }

  // ========================================================
  // OPEN STATUS CONFIRMATION
  // ========================================================

  function requestStatusChange(assessment) {
    setPendingStatusAssessment(assessment);
    setError("");
    setSuccess("");
  }

  // ========================================================
  // CONFIRM ACTIVATE / DEACTIVATE
  // ========================================================

  async function confirmStatusChange() {
    if (!pendingStatusAssessment) return;

    const assessment = pendingStatusAssessment;
    const action = assessment.isActive ? "deactivate" : "activate";

    setStatusUpdatingId(assessment.assessmentId);
    setError("");
    setSuccess("");

    try {
      await apiRequest(
        `/api/Assessment/${assessment.assessmentId}/status`,
        {
          method: "PATCH",
          body: JSON.stringify({
            isActive: !assessment.isActive,
          }),
        }
      );

      setPendingStatusAssessment(null);
      setSuccess(`Assessment ${action}d successfully.`);

      await loadAssessments();
    } catch (err) {
      setError(err.message || `Unable to ${action} assessment.`);
    } finally {
      setStatusUpdatingId(null);
    }
  }

  // ========================================================
  // PUBLISH / CREATE DRAFT / DISCARD DRAFT
  // ========================================================

  function requestVersionAction(type, assessment) {
    setPendingVersionAction({ type, assessment });
    setVersionActionError("");
    setError("");
    setSuccess("");
  }

  function cancelVersionAction() {
    if (versionActionWorking) return;

    setPendingVersionAction(null);
    setVersionActionError("");
  }

  async function confirmVersionAction() {
    if (!pendingVersionAction) return;

    const { type, assessment } = pendingVersionAction;
    const id = assessment.assessmentId;

    setVersionActionWorking(true);
    setVersionActionError("");

    try {
      let data = null;

      if (type === "publish") {
        data = await apiRequest(`/api/Assessment/${id}/publish`, {
          method: "POST",
        });
      } else if (type === "draft") {
        data = await apiRequest(`/api/Assessment/${id}/draft`, {
          method: "POST",
        });
      } else {
        data = await apiRequest(`/api/Assessment/${id}/draft`, {
          method: "DELETE",
        });
      }

      setPendingVersionAction(null);
      setSuccess(data?.message || "Action completed successfully.");

      await loadAssessments();
    } catch (err) {
      setVersionActionError(err.message || "Unable to complete the action.");
    } finally {
      setVersionActionWorking(false);
    }
  }

  // ========================================================
  // RENDER
  // ========================================================

  return (
    <DashboardLayout role="Admin" title="Assessment Management">
      <main className="min-h-full bg-[#F6F8FC] px-1 pb-8">
        {/* PAGE HEADER */}

        <div className="mb-7 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <div className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-indigo-600">
              <ClipboardCheck size={15} />
              Learning Workspace
            </div>

            <h1 className="text-2xl font-bold tracking-tight text-[#17233F] sm:text-3xl">
              Assessment Management
            </h1>

            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">
              Create and manage skill assessments and overall MCQ assessments.
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                loadAssessments();
                loadSkills();
                loadSkillLevels();
              }}
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-[#17233F] shadow-sm transition hover:border-slate-300 hover:bg-slate-50 disabled:opacity-60"
            >
              <RefreshCw
                size={16}
                className={loading ? "animate-spin" : ""}
              />
              Refresh
            </button>

            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700"
            >
              <Plus size={17} />
              Create Assessment
            </button>
          </div>
        </div>

        {/* ERROR */}

        {error && (
          <div
            role="alert"
            className="mb-5 flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700"
          >
            <AlertCircle size={19} className="mt-0.5 shrink-0" />
            <p>{error}</p>

            <button
              type="button"
              onClick={() => setError("")}
              className="ml-auto rounded-md p-1 hover:bg-rose-100"
              aria-label="Dismiss error"
            >
              <X size={16} />
            </button>
          </div>
        )}

        {/* SUCCESS */}

        {success && (
          <div
            role="status"
            className="mb-5 flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700"
          >
            <CheckCircle2 size={19} className="mt-0.5 shrink-0" />
            <p>{success}</p>

            <button
              type="button"
              onClick={() => setSuccess("")}
              className="ml-auto rounded-md p-1 hover:bg-emerald-100"
              aria-label="Dismiss success message"
            >
              <X size={16} />
            </button>
          </div>
        )}

        {/* STATISTICS */}

        <section className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            title="Total Assessments"
            value={assessments.length}
            icon={ClipboardCheck}
            tone="bg-indigo-50 text-indigo-600"
            description="All created assessments"
          />

          <StatCard
            title="Live Assessments"
            value={liveCount}
            icon={CheckCircle2}
            tone="bg-emerald-50 text-emerald-600"
            description="Published and active"
          />

          <StatCard
            title="Draft Versions"
            value={draftCount}
            icon={Layers}
            tone="bg-amber-50 text-amber-600"
            description="Waiting to be published"
          />

          <StatCard
            title="Inactive Assessments"
            value={inactiveCount}
            icon={Power}
            tone="bg-slate-100 text-slate-600"
            description="Currently disabled"
          />
        </section>

        {/* ASSESSMENT TABLE */}

        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          {/* TABLE HEADER */}

          <div className="flex flex-col gap-4 border-b border-slate-100 p-5 xl:flex-row xl:items-center xl:justify-between">
            <div className="min-w-0">
              <h2 className="text-base font-bold leading-6 text-[#17233F]">
                Assessment List
              </h2>

              <p className="mt-1 text-xs leading-5 text-slate-500">
                Manage assessment details, versions and questions.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(220px,1fr)_180px] xl:w-auto xl:flex">
              <div className="relative min-w-0">
                <Search
                  size={17}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                />

                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search assessments..."
                  className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 sm:w-full xl:w-64"
                />
              </div>

              <select
                value={statusFilter}
                onChange={(event) => setStatusFilter(event.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-600 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 sm:w-full xl:w-44"
              >
                <option value="All">All Assessments</option>
                <option value="Active">Active Only</option>
                <option value="Inactive">Inactive Only</option>
                <option value="Live">Live (Published)</option>
                <option value="Draft">Has Draft</option>
              </select>
            </div>
          </div>

          {/* LOADING / EMPTY / TABLE */}

          {loading ? (
            <div className="flex h-60 flex-col items-center justify-center gap-3">
              <RefreshCw size={25} className="animate-spin text-indigo-500" />

              <p className="text-sm font-medium text-slate-500">
                Loading assessments...
              </p>
            </div>
          ) : filteredAssessments.length === 0 ? (
            <div className="flex min-h-72 flex-col items-center justify-center px-5 text-center">
              <div className="rounded-2xl bg-indigo-50 p-4 text-indigo-500">
                <ClipboardCheck size={34} />
              </div>

              <p className="mt-4 font-semibold text-[#17233F]">
                No assessments found
              </p>

              <p className="mt-1 max-w-sm text-sm text-slate-400">
                Create an assessment or change your search and filter options.
              </p>

              {search || statusFilter !== "All" ? (
                <button
                  type="button"
                  onClick={() => {
                    setSearch("");
                    setStatusFilter("All");
                  }}
                  className="mt-4 text-sm font-semibold text-indigo-600 hover:text-indigo-700"
                >
                  Clear filters
                </button>
              ) : (
                <button
                  type="button"
                  onClick={openCreateModal}
                  className="mt-4 inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
                >
                  <Plus size={16} />
                  Create your first assessment
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1150px] text-left">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/80 text-[11px] font-bold uppercase tracking-[0.07em] text-slate-500">
                    <th className="px-4 py-4">Assessment</th>
                    <th className="px-4 py-4">Type / Skill</th>
                    <th className="px-4 py-4">Duration</th>
                    <th className="px-4 py-4">Passing %</th>
                    <th className="px-4 py-4">Questions</th>
                    <th className="px-4 py-4">Version</th>
                    <th className="px-4 py-4 text-center">Status & Actions</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100">
                  {filteredAssessments.map((assessment) => (
                    <tr
                      key={assessment.assessmentId}
                      className="group transition-colors duration-150 hover:bg-indigo-50/30"
                    >
                      {/* ASSESSMENT */}

                      <td className="px-4 py-5">
                        <div className="flex items-start gap-3">
                          <div className="mt-0.5 shrink-0 rounded-xl border border-indigo-100 bg-indigo-50 p-2.5 text-indigo-600">
                            <FileText size={18} />
                          </div>

                          <div className="max-w-[245px] min-w-0">
                            <button
                              type="button"
                              onClick={() => setViewingAssessment(assessment)}
                              className="text-left font-semibold leading-5 text-[#17233F] transition hover:text-indigo-600"
                              title="View assessment details"
                            >
                              {assessment.assessmentName}
                            </button>

                            <p className="mt-1.5 line-clamp-2 text-xs leading-5 text-slate-500">
                              {assessment.description || "No description added"}
                            </p>

                            <p className="mt-2 inline-flex items-center gap-1.5 text-[11px] text-slate-400">
                              <CalendarDays size={12} />
                              Created {formatDate(assessment.createdAt)}
                            </p>
                          </div>
                        </div>
                      </td>

                      {/* TYPE / SKILL */}

                      <td className="px-4 py-5">
                        <span
                          className={`inline-flex rounded-lg px-2.5 py-1.5 text-xs font-semibold ${
                            assessment.assessmentType === "Skill"
                              ? "bg-violet-50 text-violet-700"
                              : "bg-blue-50 text-blue-700"
                          }`}
                        >
                          {assessment.assessmentType === "Skill"
                            ? "Skill"
                            : "MCQ"}
                        </span>

                        <p className="mt-2 max-w-[130px] text-xs font-medium text-slate-600">
                          {assessment.assessmentType === "Skill"
                            ? assessment.skillName || "Skill not found"
                            : "Multiple skills"}
                        </p>
                      </td>

                      {/* DURATION */}

                      <td className="px-4 py-5">
                        <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-sm font-medium text-slate-600">
                          <Clock size={14} className="text-slate-400" />

                          {assessment.durationMinutes
                            ? `${assessment.durationMinutes} min`
                            : "Not set"}
                        </span>
                      </td>

                      {/* PASSING PERCENTAGE */}

                      <td className="px-4 py-5">
                        <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-sm font-medium text-slate-600">
                          <Award size={15} className="text-slate-400" />

                          {assessment.passingPercentage != null
                            ? `${assessment.passingPercentage}%`
                            : "Not set"}
                        </span>
                      </td>

                      {/* QUESTIONS */}

                      <td className="px-4 py-5">
                        <span className="inline-flex items-center gap-2 rounded-lg bg-slate-50 px-2.5 py-1.5 text-sm font-semibold text-slate-600">
                          <BookOpen size={15} className="text-slate-400" />
                          {assessment.questionCount ?? 0}
                        </span>
                      </td>

                      {/* VERSION */}

                      <td className="px-4 py-5">
                        <div className="min-w-[150px]">
                          <p className="mb-2 whitespace-nowrap text-sm font-semibold text-[#17233F]">
                            {assessment.versionNumber
                              ? `Version ${assessment.versionNumber}`
                              : "No version"}
                          </p>

                          <VersionBadge status={assessment.versionStatus} />

                          {assessment.versionStatus === "Draft" && (
                            <p className="mt-2 text-[11px] leading-4 text-slate-500">
                              {assessment.publishedVersionNumber
                                ? `Live: Version ${assessment.publishedVersionNumber}`
                                : "Not live yet"}
                            </p>
                          )}

                          <div className="mt-3 flex flex-wrap gap-1.5">
                            {assessment.versionStatus === "Draft" && (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    requestVersionAction("publish", assessment)
                                  }
                                  title="Publish this draft"
                                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-700"
                                >
                                  <Send size={13} />
                                  Publish
                                </button>

                                {assessment.publishedVersionNumber && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      requestVersionAction("discard", assessment)
                                    }
                                    title="Discard this draft"
                                    className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-rose-600 transition hover:bg-rose-50"
                                  >
                                    <Trash2 size={13} />
                                    Discard
                                  </button>
                                )}
                              </>
                            )}

                            {assessment.versionStatus === "Published" && (
                              <button
                                type="button"
                                onClick={() =>
                                  requestVersionAction("draft", assessment)
                                }
                                title="Create a new draft to edit"
                                className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-indigo-600 transition hover:bg-indigo-50"
                              >
                                <FilePlus2 size={13} />
                                New Draft
                              </button>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* STATUS AND ACTIONS */}

                      <td className="px-4 py-5">
                        <div className="flex min-w-[250px] items-center justify-center gap-2">
                          <ActiveToggle
                            isActive={Boolean(assessment.isActive)}
                            disabled={
                              statusUpdatingId === assessment.assessmentId
                            }
                            onClick={() => requestStatusChange(assessment)}
                          />

                          <div className="mx-1 h-8 w-px shrink-0 bg-slate-200" />

                          <div className="flex shrink-0 items-center gap-1.5">
                            {/* VIEW DETAILS */}

                            <button
                              type="button"
                              onClick={() => setViewingAssessment(assessment)}
                              title="View Details"
                              aria-label="View Details"
                              className="rounded-lg border border-slate-200 bg-white p-2 text-slate-600 transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-600"
                            >
                              <Eye size={16} />
                            </button>

                            {/* MANAGE QUESTIONS */}

                            <button
                              type="button"
                              onClick={() =>
                                navigate(
                                  `/admin/assessments/${assessment.assessmentId}/questions`
                                )
                              }
                              title="Manage Questions"
                              aria-label="Manage Questions"
                              className="rounded-lg border border-indigo-200 bg-white p-2 text-indigo-600 transition hover:border-indigo-400 hover:bg-indigo-50"
                            >
                              <FileText size={16} />
                            </button>

                            {/* EDIT */}

                            <button
                              type="button"
                              onClick={() => openEditModal(assessment)}
                              title="Edit Assessment"
                              aria-label="Edit Assessment"
                              className="rounded-lg border border-slate-200 bg-white p-2 text-slate-600 transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-600"
                            >
                              <Pencil size={16} />
                            </button>
                          </div>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* TABLE FOOTER */}

          <div className="flex flex-col gap-2 border-t border-slate-100 bg-slate-50/50 px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-slate-500">
              Showing{" "}
              <strong className="text-slate-700">
                {filteredAssessments.length}
              </strong>{" "}
              of{" "}
              <strong className="text-slate-700">{assessments.length}</strong>{" "}
              assessments
            </p>

            <p className="text-xs leading-5 text-slate-400">
              <ShieldCheck size={13} className="mr-1 inline" />
              Active / Inactive is separate from Draft / Published version status.
            </p>
          </div>
        </section>

        {/* CREATE / EDIT MODAL */}

        <AssessmentModal
          open={modalOpen}
          editingAssessment={editingAssessment}
          skills={skills}
          skillLevels={skillLevels}
          onClose={() => {
            if (!saving) {
              setModalOpen(false);
              setEditingAssessment(null);
            }
          }}
          onSave={handleSave}
          saving={saving}
        />

        {/* ASSESSMENT DETAILS MODAL */}

        <AssessmentDetailsModal
          assessment={viewingAssessment}
          onClose={() => setViewingAssessment(null)}
          onEdit={openEditModal}
        />

        {/* PUBLISH / CREATE DRAFT / DISCARD CONFIRMATION */}

        <VersionActionModal
          action={pendingVersionAction}
          working={versionActionWorking}
          error={versionActionError}
          onCancel={cancelVersionAction}
          onConfirm={confirmVersionAction}
        />

        {/* ACTIVATE / DEACTIVATE CONFIRMATION */}

        <StatusConfirmModal
          assessment={pendingStatusAssessment}
          updating={statusUpdatingId !== null}
          onCancel={() => {
            if (statusUpdatingId === null) {
              setPendingStatusAssessment(null);
            }
          }}
          onConfirm={confirmStatusChange}
        />
      </main>c
    </DashboardLayout>
  );
}