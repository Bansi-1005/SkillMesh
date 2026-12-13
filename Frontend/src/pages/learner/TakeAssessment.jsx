import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Timer,
} from "lucide-react";
import { Link, useNavigate, useParams } from "react-router-dom";
import DashboardLayout from "../../components/DashboardLayout";

const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || "http://localhost:5182"
).replace(/\/+$/, "");

async function apiRequest(path, method = "GET", body = null) {
  const token = localStorage.getItem("skillmesh_token");

  const response = await fetch(`${API_BASE_URL}${path}`, {
    method,
    headers: {
      Accept: "application/json",
      ...(body !== null ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body !== null ? { body: JSON.stringify(body) } : {}),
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

function getOptions(question) {
  return ["A", "B", "C", "D"]
    .map((letter) => ({
      letter,
      text: question[`option${letter}`],
    }))
    .filter(
      (option) =>
        typeof option.text === "string" &&
        option.text.trim().length > 0
    );
}

function formatTime(totalSeconds) {
  const safeSeconds = Math.max(0, totalSeconds);
  const minutes = Math.floor(safeSeconds / 60);
  const seconds = safeSeconds % 60;

  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

export default function TakeAssessment() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [session, setSession] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [answers, setAnswers] = useState({});
  const [remainingSeconds, setRemainingSeconds] = useState(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [startError, setStartError] = useState("");

  // Prevent duplicate timeout requests.
  const timeoutStartedRef = useRef(false);

  const answeredCount = questions.filter(
    (question) => Boolean(answers[question.questionId])
  ).length;

  // Load or resume the attempt and then load its questions.
  useEffect(() => {
    let active = true;

    async function startAndLoadAssessment() {
      try {
        setLoading(true);
        setError("");

        const sessionData = await apiRequest(
          `/api/LearnerAssessment/start/${id}`,
          "POST"
        );

        if (!active) return;

        setSession(sessionData);

        const questionData = await apiRequest(
          `/api/LearnerAssessment/attempt/${sessionData.assessmentAttemptId}/questions`
        );

        if (!Array.isArray(questionData)) {
          throw new Error("Unexpected response while loading questions.");
        }

        if (active) {
          setQuestions(questionData);
        }
      } catch (err) {
        if (active) {
          setStartError(err.message || "Unable to start this assessment.");
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    startAndLoadAssessment();

    return () => {
      active = false;
    };
  }, [id]);

  // Convert backend expiry time into a countdown.
  useEffect(() => {
    if (!session || !session.durationMinutes || !session.expiresAt) {
      setRemainingSeconds(null);
      return;
    }

    const expiryMilliseconds = new Date(session.expiresAt).getTime();

    if (!Number.isFinite(expiryMilliseconds)) {
      setError("The assessment expiry time is invalid. Please contact support.");
      return;
    }

    function updateRemainingTime() {
      const seconds = Math.max(
        0,
        Math.ceil((expiryMilliseconds - Date.now()) / 1000)
      );

      setRemainingSeconds(seconds);
    }

    updateRemainingTime();

    const intervalId = window.setInterval(updateRemainingTime, 1000);

    return () => window.clearInterval(intervalId);
  }, [session]);

  function selectAnswer(questionId, option) {
    setAnswers((current) => ({
      ...current,
      [questionId]: option,
    }));
  }

  const handleTimeout = useCallback(async () => {
    if (!session || timeoutStartedRef.current) return;

    timeoutStartedRef.current = true;
    setSubmitting(true);
    setError("");

    const payload = {
      answers: questions
        .filter((question) => answers[question.questionId])
        .map((question) => ({
          questionId: question.questionId,
          selectedOption: answers[question.questionId],
        })),
    };

    try {
      const result = await apiRequest(
        `/api/LearnerAssessment/attempt/${session.assessmentAttemptId}/timeout`,
        "POST",
        payload
      );

      navigate("/learner/assessment-result", {
        replace: true,
        state: { result },
      });
    } catch (err) {
      setError(
        err.message ||
          "Unable to submit the expired assessment. Please refresh and check your results."
      );
      setSubmitting(false);
    }
  }, [session, questions, answers, navigate]);

  // Automatically close the attempt when the countdown reaches zero.
  useEffect(() => {
    if (
      remainingSeconds === 0 &&
      session &&
      questions.length > 0 &&
      !timeoutStartedRef.current
    ) {
      handleTimeout();
    }
  }, [remainingSeconds, session, questions.length, handleTimeout]);

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");

    if (!session) {
      setError("Assessment session not found. Please try again.");
      return;
    }

    if (questions.length === 0) {
      setError("This assessment does not contain any questions.");
      return;
    }

    if (remainingSeconds === 0) {
      handleTimeout();
      return;
    }

    if (answeredCount !== questions.length) {
      setError("Please answer every question before submitting.");
      return;
    }

    if (submitting || timeoutStartedRef.current) return;

    try {
      setSubmitting(true);

      const payload = {
        answers: questions.map((question) => ({
          questionId: question.questionId,
          selectedOption: answers[question.questionId],
        })),
      };

      const result = await apiRequest(
        `/api/LearnerAssessment/attempt/${session.assessmentAttemptId}/submit`,
        "POST",
        payload
      );

      navigate("/learner/assessment-result", {
        replace: true,
        state: { result },
      });
    } catch (err) {
      setError(err.message || "Unable to submit the assessment.");
      setSubmitting(false);
    }
  }

  const timeIsLow =
    remainingSeconds !== null && remainingSeconds <= 60;

  return (
    <DashboardLayout role="Learner" title="Take Assessment">
      <div className="mx-auto max-w-4xl">
        <Link
          to="/learner/assessments"
          className="inline-flex items-center gap-2 text-sm font-semibold text-indigo-600 hover:text-indigo-800"
        >
          <ArrowLeft size={17} />
          Back to assessments
        </Link>

        {loading ? (
          <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-8 text-center text-slate-500">
            Starting assessment and loading questions...
          </div>
        ) : (
          <>
            {session && (
              <header className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <p className="text-sm font-semibold uppercase tracking-wide text-indigo-600">
                  {session.assessmentType || "Skill"} assessment
                </p>

                <h1 className="mt-2 text-2xl font-bold text-[#17233F]">
                  {session.assessmentName}
                </h1>

                <div className="mt-4 flex flex-wrap items-center gap-4 text-sm text-slate-500">
                  <span>{questions.length} questions</span>

                  <span className="inline-flex items-center gap-2">
                    <Clock size={16} />
                    {session.durationMinutes
                      ? `${session.durationMinutes} minutes`
                      : "No time limit"}
                  </span>

                  <span>Attempt {session.attemptNumber}</span>
                </div>

                {remainingSeconds !== null && (
                  <div
                    className={`mt-5 flex items-center justify-between rounded-xl border p-4 ${
                      timeIsLow
                        ? "border-red-200 bg-red-50 text-red-700"
                        : "border-indigo-100 bg-indigo-50 text-indigo-700"
                    }`}
                  >
                    <span className="inline-flex items-center gap-2 text-sm font-semibold">
                      <Timer size={19} />
                      Time remaining
                    </span>

                    <span className="font-mono text-2xl font-bold tabular-nums">
                      {formatTime(remainingSeconds)}
                    </span>
                  </div>
                )}
              </header>
            )}

            {error && (
              <div
                role="alert"
                className="mt-5 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
              >
                <AlertCircle size={18} className="mt-0.5 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {submitting && remainingSeconds === 0 && (
              <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
                Time is over. Saving your selected answers...
              </div>
            )}

            {session && questions.length > 0 && (
              <form onSubmit={handleSubmit} className="mt-6 space-y-5">
                {questions.map((question) => (
                  <fieldset
                    key={question.questionId}
                    disabled={submitting || remainingSeconds === 0}
                    className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
                  >
                    <legend className="sr-only">
                      Question {question.questionNumber}
                    </legend>

                    <p className="font-semibold leading-6 text-[#17233F]">
                      <span className="mr-2 text-indigo-600">
                        {question.questionNumber}.
                      </span>
                      {question.questionText}
                    </p>

                    <div className="mt-4 space-y-3">
                      {getOptions(question).map(({ letter, text }) => (
                        <label
                          key={letter}
                          className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition ${
                            answers[question.questionId] === letter
                              ? "border-indigo-400 bg-indigo-50"
                              : "border-slate-200 hover:bg-slate-50"
                          }`}
                        >
                          <input
                            type="radio"
                            name={`question-${question.questionId}`}
                            value={letter}
                            checked={answers[question.questionId] === letter}
                            onChange={() =>
                              selectAnswer(question.questionId, letter)
                            }
                            className="mt-1 accent-indigo-600"
                          />

                          <span className="text-sm leading-6 text-slate-700">
                            <span className="mr-2 font-semibold">
                              {letter}.
                            </span>
                            {text}
                          </span>
                        </label>
                      ))}
                    </div>
                  </fieldset>
                ))}

                <div className="flex flex-col-reverse justify-between gap-3 sm:flex-row sm:items-center">
                  <p className="text-sm text-slate-500">
                    {answeredCount} of {questions.length} answered
                  </p>

                  <button
                    type="submit"
                    disabled={
                      submitting ||
                      remainingSeconds === 0 ||
                      answeredCount !== questions.length
                    }
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#5540F5] px-5 py-3 text-sm font-semibold text-white hover:bg-[#4430DF] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <CheckCircle2 size={17} />
                    {submitting ? "Submitting..." : "Submit assessment"}
                  </button>
                </div>
              </form>
            )}

            {session && questions.length === 0 && !error && (
              <div className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
                No questions were returned for this assessment.
              </div>
            )}
          </>
        )}
      </div>
      {startError && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          role="presentation"
        >
          <section
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="assessment-start-error-title"
            aria-describedby="assessment-start-error-description"
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl"
          >
            <div className="flex items-start gap-3">
              <span className="rounded-xl bg-amber-100 p-2 text-amber-700">
                <AlertCircle size={20} />
              </span>
              <div>
                <h2
                  id="assessment-start-error-title"
                  className="text-lg font-bold text-[#17233F]"
                >
                  Assessment unavailable
                </h2>
                <p
                  id="assessment-start-error-description"
                  className="mt-2 text-sm leading-6 text-slate-600"
                >
                  {startError}
                </p>
              </div>
            </div>
            <Link
              to="/learner/assessments"
              className="mt-6 inline-flex w-full justify-center rounded-xl bg-[#5540F5] px-4 py-3 text-sm font-semibold text-white hover:bg-[#4430DF]"
            >
              Back to assessments
            </Link>
          </section>
        </div>
      )}
    </DashboardLayout>
  );
}