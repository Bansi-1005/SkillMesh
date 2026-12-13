import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  ClipboardCheck,
  Clock,
  RefreshCw,
  Lock,
  X,
} from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import DashboardLayout from "../../components/DashboardLayout";

const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || "http://localhost:5182"
).replace(/\/+$/, "");

async function apiRequest(path) {
  const token = localStorage.getItem("skillmesh_token");

  const response = await fetch(`${API_BASE_URL}${path}`, {
    method: "GET",
    headers: {
      Accept: "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });

  const text = await response.text();
  let data;

  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }

  if (!response.ok) {
    throw new Error(
      typeof data === "string"
        ? data
        : data?.message ||
          data?.Message ||
          data?.title ||
          `Request failed with status ${response.status}.`
    );
  }

  return data;
}

function formatDuration(minutes) {
  return minutes ? `${minutes} minutes` : "No time limit";
}

export default function AvailableAssessments() {
  const [assessments, setAssessments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [lockDialogMessage, setLockDialogMessage] = useState("");
  const [params] = useSearchParams();
  const skill = params.get("skill");

  const loadAssessments = useCallback(async () => {
    try {
      setError("");

      const data = await apiRequest("/api/LearnerAssessment/available");

      if (!Array.isArray(data)) {
        throw new Error("Unexpected response from the assessment service.");
      }

      setAssessments(data);
    } catch (err) {
      setError(err.message || "Unable to load assessments.");
    } finally {
      setLoading(false);
    }
  }, []);

  function refreshAssessments() {
    setLoading(true);
    loadAssessments();
  }

  useEffect(() => {
    loadAssessments();
  }, [loadAssessments]);

  const visible = assessments.filter((a) => !skill || a.skillName === skill);

  return (
    <DashboardLayout role="Learner" title="Skill Assessments">
      <div className="mx-auto max-w-6xl">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="text-sm font-semibold text-indigo-600">
              YOUR LEARNING
            </p>

            <h1 className="mt-2 text-3xl font-bold text-[#17233F]">
              Skill assessments
            </h1>

            <p className="mt-2 text-slate-500">
              Check your knowledge and track your skills.
            </p>
          </div>

          <button
            type="button"
            onClick={refreshAssessments}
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

        {error && (
          <div
            role="alert"
            className="mt-6 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
          >
            <AlertCircle size={18} className="mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {loading ? (
          <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-8 text-center text-slate-500">
            Loading assessments...
          </div>
        ) : !error && visible.length === 0 ? (
          <div className="mt-8 rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
            <ClipboardCheck
              className="mx-auto text-slate-400"
              size={32}
            />

            <h2 className="mt-4 text-lg font-semibold text-[#17233F]">
              No assessments available
            </h2>

            <p className="mt-2 text-sm text-slate-500">
              There are currently no published assessments available for you.
            </p>
          </div>
        ) : (
          <div className="mt-8 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            {visible.map((assessment) => {
              const isFinal = assessment.isFinalAssessment;

              const lockMessage =
                assessment.eligibilityMessage ||
                assessment.availabilityMessage;

              return (
                <article
                  key={`${assessment.assessmentId}-${assessment.assessmentVersionId}`}
                  className="flex flex-col rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
                >
                  <div className="flex items-start justify-between gap-3">
                    <span className="rounded-xl bg-indigo-50 p-3 text-indigo-600">
                      <ClipboardCheck size={22} />
                    </span>

                    <span
                      className={`rounded-full px-3 py-1 text-xs font-semibold ${
                        isFinal
                          ? "bg-violet-50 text-violet-700"
                          : "bg-emerald-50 text-emerald-700"
                      }`}
                    >
                      {isFinal ? "Final assessment" : assessment.assessmentType || "Assessment"}
                    </span>
                  </div>

                  <h2 className="mt-5 text-lg font-bold text-[#17233F]">
                    {assessment.assessmentName}
                  </h2>

                  <p className="mt-2 flex-1 text-sm leading-6 text-slate-500">
                    {assessment.description ||
                      "Test your knowledge with this assessment."}
                  </p>

                  {assessment.skillName && (
                    <p className="mt-3 text-sm text-slate-600">
                      Skill: <strong>{assessment.skillName}</strong>
                    </p>
                  )}

                  {assessment.skillName && (
                    <p className="mt-2 text-sm text-slate-600">
                      Certified level:{" "}
                      <strong>{assessment.skillLevelName || "Not configured"}</strong>
                    </p>
                  )}

                  {isFinal && assessment.jobRoleName && (
                    <p className="mt-3 text-sm text-slate-600">
                      Career goal: <strong>{assessment.jobRoleName}</strong>
                    </p>
                  )}

                  <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2 border-t border-slate-100 pt-4 text-sm text-slate-500">
                    <span className="inline-flex items-center gap-2">
                      <Clock size={16} />
                      {formatDuration(assessment.durationMinutes)}
                    </span>

                    <span>{assessment.questionCount} questions</span>

                    {assessment.passingPercentage != null && (
                      <span>
                        Pass mark: {assessment.passingPercentage}%
                      </span>
                    )}
                  </div>

                  <div className="mt-4 text-sm text-slate-500">
                    Attempts remaining: {assessment.remainingAttempts}
                  </div>

                  {lockMessage && (
                    <p
                      className={`mt-3 rounded-lg p-3 text-sm ${
                        assessment.canStart
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-amber-50 text-amber-800"
                      }`}
                    >
                      {lockMessage}
                    </p>
                  )}

                  {assessment.canStart ? (
                    <Link
                      to={`/learner/assessments/${assessment.assessmentId}`}
                      className="mt-5 inline-flex items-center justify-center gap-2 rounded-xl bg-[#5540F5] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#4430DF]"
                    >
                      Start assessment
                      <ArrowRight size={17} />
                    </Link>
                  ) : (
                    <div className="mt-5 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled
                        className="inline-flex cursor-not-allowed items-center justify-center gap-2 rounded-xl bg-slate-200 px-4 py-3 text-sm font-semibold text-slate-500"
                      >
                        <Lock size={16} />
                        Not available
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setLockDialogMessage(
                            lockMessage || "This assessment is not available yet."
                          )
                        }
                        className="rounded-lg px-2 py-2 text-sm font-semibold text-amber-700 hover:bg-amber-50"
                      >
                        Why is it locked?
                      </button>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>
      {lockDialogMessage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          role="presentation"
        >
          <section
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="assessment-eligibility-title"
            aria-describedby="assessment-eligibility-description"
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl"
          >
            <div className="flex items-start gap-3">
              <span className="rounded-xl bg-amber-100 p-2 text-amber-700">
                <Lock size={20} />
              </span>
              <div className="min-w-0 flex-1">
                <h2
                  id="assessment-eligibility-title"
                  className="text-lg font-bold text-[#17233F]"
                >
                  Assessment unavailable
                </h2>
                <p
                  id="assessment-eligibility-description"
                  className="mt-2 text-sm leading-6 text-slate-600"
                >
                  {lockDialogMessage}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLockDialogMessage("")}
                aria-label="Close assessment eligibility message"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X size={18} />
              </button>
            </div>
            <button
              type="button"
              onClick={() => setLockDialogMessage("")}
              className="mt-6 w-full rounded-xl bg-[#5540F5] px-4 py-3 text-sm font-semibold text-white hover:bg-[#4430DF]"
            >
              Got it
            </button>
          </section>
        </div>
      )}
    </DashboardLayout>
  );
}