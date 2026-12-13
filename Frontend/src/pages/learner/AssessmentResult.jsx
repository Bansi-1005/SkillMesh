
import { useEffect, useState } from "react";
import {
  CheckCircle2,
  ClipboardList,
  RotateCcw,
  XCircle,
} from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import DashboardLayout from "../../components/DashboardLayout";

const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || "http://localhost:5182"
).replace(/\/+$/, "");

async function getResults() {
  const token = localStorage.getItem("skillmesh_token");

  const response = await fetch(
    `${API_BASE_URL}/api/LearnerAssessment/results`,
    {
      headers: {
        Accept: "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    }
  );

  const text = await response.text();
  let data;

  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }

  if (!response.ok) {
    throw new Error(
      data?.message ||
        data?.Message ||
        `Request failed with status ${response.status}.`
    );
  }

  return data;
}

export default function AssessmentResult() {
  const location = useLocation();

  const [result, setResult] = useState(
    location.state?.result || null
  );

  const [loading, setLoading] = useState(!location.state?.result);
  const [error, setError] = useState("");

  useEffect(() => {
    if (location.state?.result) return;

    let active = true;

    async function loadResults() {
      try {
        const results = await getResults();

        if (active) {
          setResult(
            Array.isArray(results) && results.length > 0
              ? results[0]
              : null
          );
        }
      } catch (err) {
        if (active) {
          setError(err.message || "Unable to load assessment results.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    loadResults();

    return () => {
      active = false;
    };
  }, [location.state]);

  return (
    <DashboardLayout role="Learner" title="Assessment Result">
      <div className="mx-auto max-w-3xl">
        {loading ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-slate-500">
            Loading assessment result...
          </div>
        ) : error ? (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {error}
          </div>
        ) : !result ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
            <ClipboardList
              className="mx-auto text-slate-400"
              size={36}
            />

            <h1 className="mt-4 text-2xl font-bold text-[#17233F]">
              No assessment result to show
            </h1>

            <p className="mt-2 text-slate-500">
              Complete an assessment to see your score here.
            </p>

            <Link
              to="/learner/assessments"
              className="mt-6 inline-flex items-center gap-2 rounded-xl bg-[#5540F5] px-5 py-3 text-sm font-semibold text-white hover:bg-[#4430DF]"
            >
              <RotateCcw size={17} />
              View assessments
            </Link>
          </div>
        ) : (
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div
              className={`p-8 text-center ${
                result.isPassed
                  ? "bg-emerald-50"
                  : "bg-amber-50"
              }`}
            >
              {result.isPassed ? (
                <CheckCircle2
                  className="mx-auto text-emerald-600"
                  size={44}
                />
              ) : (
                <XCircle
                  className="mx-auto text-amber-600"
                  size={44}
                />
              )}

              <p className="mt-4 text-sm font-semibold uppercase tracking-wide text-slate-500">
                Assessment complete
              </p>

              <h1 className="mt-2 text-2xl font-bold text-[#17233F]">
                {result.assessmentName}
              </h1>

              <p className="mt-5 text-5xl font-extrabold text-[#17233F]">
                {Number(result.score).toFixed(2)}%
              </p>

              <p
                className={`mt-3 font-semibold ${
                  result.isPassed
                    ? "text-emerald-700"
                    : "text-amber-700"
                }`}
              >
                {result.isPassed ? "You passed!" : "Keep practicing"}
              </p>
            </div>

            <div className="p-6 sm:p-8">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-xl bg-slate-50 p-4">
                  <p className="text-sm text-slate-500">
                    Correct answers
                  </p>

                  <p className="mt-1 text-xl font-bold text-[#17233F]">
                    {result.correctAnswers} / {result.totalQuestions}
                  </p>
                </div>

                {result.passingPercentage != null && (
                  <div className="rounded-xl bg-slate-50 p-4">
                    <p className="text-sm text-slate-500">
                      Passing score
                    </p>

                    <p className="mt-1 text-xl font-bold text-[#17233F]">
                      {result.passingPercentage}%
                    </p>
                  </div>
                )}

                <div className="rounded-xl bg-slate-50 p-4">
                  <p className="text-sm text-slate-500">
                    Attempt number
                  </p>

                  <p className="mt-1 text-xl font-bold text-[#17233F]">
                    {result.attemptNumber}
                  </p>
                </div>

                <div className="rounded-xl bg-slate-50 p-4">
                  <p className="text-sm text-slate-500">
                    Status
                  </p>

                  <p className="mt-1 text-xl font-bold text-[#17233F]">
                    {result.attemptStatus}
                  </p>
                </div>
              </div>

              {result.isPassed && result.skillLevelAchievedName && (
                <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                  <p className="text-sm text-emerald-700">
                    Verified skill level achieved
                  </p>
                  <p className="mt-1 text-lg font-bold text-emerald-800">
                    {result.skillLevelAchievedName}
                  </p>
                </div>
              )}

              <div className="mt-6 flex flex-col gap-3 sm:flex-row">
                <Link
                  to="/learner/assessments"
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#5540F5] px-5 py-3 text-sm font-semibold text-white hover:bg-[#4430DF]"
                >
                  <RotateCcw size={17} />
                  Back to assessments
                </Link>

                <Link
                  to="/learner"
                  className="inline-flex flex-1 items-center justify-center rounded-xl border border-slate-200 px-5 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Learner dashboard
                </Link>
              </div>
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
