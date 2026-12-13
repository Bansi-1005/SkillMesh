import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Clock3,
  GraduationCap,
  LockKeyhole,
  Sparkles,
  X,
} from "lucide-react";
import { Link } from "react-router-dom";
import DashboardLayout from "../../components/DashboardLayout";

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || "http://localhost:5182";

function LearningPath() {
  const [courses, setCourses] = useState([]);
  const [selectedCourse, setSelectedCourse] = useState(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [lockMessage, setLockMessage] = useState("");

  const token = localStorage.getItem("skillmesh_token");

  const apiRequest = useCallback(
    async (url, options = {}) => {
      const response = await fetch(`${API_BASE_URL}${url}`, {
        ...options,
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
          ...options.headers,
        },
      });

      const data = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(data?.message || "Something went wrong.");
      }

      return data;
    },
    [token]
  );

  const fetchCourses = useCallback(
    () => apiRequest("/api/LearnerLearningPath"),
    [apiRequest]
  );

  const openCourse = async (courseId) => {
    try {
      setMessage("");
      setError("");

      const data = await apiRequest(
        `/api/LearnerLearningPath/course/${courseId}`
      );

      setSelectedCourse(data);
    } catch (err) {
      setError(err.message);
    }
  };

  const completeLesson = async (lessonId) => {
    try {
      setMessage("");
      setError("");

      await apiRequest(
        `/api/LearnerLearningPath/lesson/${lessonId}/complete`,
        { method: "POST" }
      );

      setMessage("Lesson completed successfully.");

      await openCourse(selectedCourse.courseId);
      setCourses((await fetchCourses()) || []);
    } catch (err) {
      setError(err.message);
    }
  };

  useEffect(() => {
    let active = true;

    fetchCourses()
      .then((data) => {
        if (active) {
          setCourses(data || []);
        }
      })
      .catch((err) => {
        if (active) {
          setError(err.message);
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [fetchCourses]);

  return (
    <DashboardLayout role="Learner" title="Learning Paths">
      <div className="mx-auto max-w-7xl">
        <div className="mb-7">
          <div className="flex items-center gap-3">
            <div className="rounded-2xl bg-indigo-50 p-3 text-[#5540F5]">
              <GraduationCap size={24} />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-[#17233F] sm:text-3xl">
                My Learning Path
              </h1>
              <p className="mt-1 text-sm text-slate-500">
                Recommended courses based on your career goal and verified
                skill gaps.
              </p>
            </div>
          </div>
        </div>

        {message && (
          <div
            role="status"
            className="mb-5 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
          >
            <CheckCircle2 size={18} />
            {message}
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
          >
            {error}
          </div>
        )}

        {loading ? (
          <div className="rounded-2xl border border-slate-100 bg-white p-8 text-center shadow-sm">
            <div className="mx-auto mb-3 h-8 w-8 animate-spin rounded-full border-4 border-indigo-100 border-t-[#5540F5]" />
            <p className="text-sm text-slate-500">Loading your learning path...</p>
          </div>
        ) : selectedCourse ? (
          <div>
            <button
              type="button"
              className="mb-4 inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold text-slate-600 transition hover:bg-white hover:text-[#5540F5]"
              onClick={() => setSelectedCourse(null)}
            >
              <ArrowLeft size={17} />
              Back to courses
            </button>

            <section className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm sm:p-8">
              <div className="mb-6 flex items-start gap-4">
                <div className="rounded-xl bg-indigo-50 p-3 text-[#5540F5]">
                  <BookOpen size={22} />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-[#17233F] sm:text-2xl">
                    {selectedCourse.courseName}
                  </h2>
                  <p className="mt-2 text-sm leading-6 text-slate-500">
                    {selectedCourse.description}
                  </p>
                </div>
              </div>

              <div className="mb-8">
                <div className="mb-2 flex justify-between text-sm">
                  <span className="font-medium text-slate-600">
                    Course progress
                  </span>
                  <span className="font-semibold text-[#5540F5]">
                    {selectedCourse.progressPercentage}%
                  </span>
                </div>
                <div
                  className="h-2.5 overflow-hidden rounded-full bg-slate-100"
                  role="progressbar"
                  aria-valuenow={selectedCourse.progressPercentage}
                  aria-valuemin="0"
                  aria-valuemax="100"
                >
                  <div
                    className="h-full rounded-full bg-[#5540F5] transition-all"
                    style={{
                      width: `${selectedCourse.progressPercentage}%`,
                    }}
                  />
                </div>
              </div>

              <section className="mb-8">
                <h3 className="mb-4 text-lg font-bold text-[#17233F]">
                  Skill-level stages
                </h3>
                <div className="grid gap-3 sm:grid-cols-2">
                  {selectedCourse.stages?.map((stage) => (
                    <article
                      key={`${stage.skillId}-${stage.skillLevelId}`}
                      className="rounded-xl border border-slate-200 p-4"
                    >
                      <p className="text-xs font-semibold uppercase tracking-wide text-[#5540F5]">
                        {stage.skillName}
                      </p>
                      <div className="mt-1 flex items-center justify-between gap-3">
                        <h4 className="font-semibold text-[#17233F]">
                          {stage.skillLevelName}
                        </h4>
                        {stage.isSkillLevelVerified || stage.isAssessmentPassed ? (
                          <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                            Verified
                          </span>
                        ) : (
                          <span className="text-xs text-slate-500">
                            {stage.lessonsComplete ? "Lessons complete" : "In progress"}
                          </span>
                        )}
                      </div>

                      {stage.isSkillLevelVerified || stage.isAssessmentPassed ? (
                        <p className="mt-2 text-xs leading-5 text-slate-500">
                          This stage is verified. You can review its lessons,
                          but do not need to repeat them.
                        </p>
                      ) : stage.isAssessmentUnlocked && stage.assessmentId ? (
                        <Link
                          to={`/learner/assessments/${stage.assessmentId}`}
                          className="mt-3 inline-flex rounded-lg bg-[#5540F5] px-3 py-2 text-xs font-semibold text-white hover:bg-[#4430DF]"
                        >
                          Take {stage.skillLevelName} assessment
                        </Link>
                      ) : stage.hasPublishedAssessment ? (
                        <div className="mt-3 flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled
                            className="inline-flex cursor-not-allowed items-center gap-2 rounded-lg bg-slate-200 px-3 py-2 text-xs font-semibold text-slate-500"
                          >
                            <LockKeyhole size={14} />
                            Assessment locked
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setLockMessage(
                                !stage.lessonsComplete
                                  ? `Complete all lessons for ${stage.skillName} — ${stage.skillLevelName} to unlock this assessment.`
                                  : `Pass the earlier skill-level assessments in this course to unlock the ${stage.skillLevelName} assessment.`
                              )
                            }
                            className="rounded-lg px-2 py-2 text-xs font-semibold text-amber-700 hover:bg-amber-50"
                          >
                            Why is it locked?
                          </button>
                        </div>
                      ) : (
                        <p className="mt-2 text-xs leading-5 text-amber-700">
                          The {stage.skillLevelName} skill assessment has not
                          been published yet.
                        </p>
                      )}
                    </article>
                  ))}
                </div>
              </section>

              <h3 className="mb-4 text-lg font-bold text-[#17233F]">
                Course lessons
              </h3>

              {selectedCourse.lessons?.length === 0 && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
                  No lessons have been added to this course yet.
                </div>
              )}

              <div className="space-y-3">
                {selectedCourse.lessons?.map((lesson) => (
                  <article
                    key={lesson.lessonId}
                    className="rounded-xl border border-slate-200 p-4 sm:p-5"
                  >
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                      <div>
                        <h4 className="font-semibold text-[#17233F]">
                          {lesson.lessonTitle}
                        </h4>
                        <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                          <span>{lesson.skillName} · {lesson.skillLevelName}</span>
                          <span aria-hidden="true">·</span>
                          <Clock3 size={14} />
                          <span>{lesson.estimatedMinutes} minutes</span>
                        </p>
                      </div>

                      {lesson.isCompleted ? (
                        <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700">
                          <CheckCircle2 size={15} />
                          {lesson.isSkippedByVerifiedSkill
                            ? "Already verified"
                            : "Completed"}
                        </span>
                      ) : (
                        <button
                          type="button"
                          className="w-fit rounded-lg bg-[#5540F5] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#4430DF] disabled:cursor-not-allowed disabled:opacity-60"
                          onClick={() => completeLesson(lesson.lessonId)}
                        >
                          Mark complete
                        </button>
                      )}
                    </div>

                    <div className="mt-4 whitespace-pre-wrap border-t border-slate-100 pt-4 text-sm leading-6 text-slate-600">
                      {lesson.lessonContent}
                    </div>
                  </article>
                ))}
              </div>

              <div className="mt-8 border-t border-slate-100 pt-6">
                <h3 className="mb-3 text-lg font-bold text-[#17233F]">
                  Final course assessment
                </h3>
                {selectedCourse.isCompleted ? (
                  <div className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm leading-6 text-emerald-800">
                    <CheckCircle2 className="shrink-0" size={19} />
                    <p>
                      Course completed. Your final assessment result is saved
                      in your learning progress.
                    </p>
                  </div>
                ) : selectedCourse.isFinalAssessmentUnlocked &&
                  selectedCourse.finalAssessmentId ? (
                  <div className="flex flex-col gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-start gap-3 text-sm leading-6 text-emerald-800">
                      <Sparkles className="mt-0.5 shrink-0" size={18} />
                      <p>
                        Lessons and skill-level assessments are complete.
                        Take the final course MCQ to complete this course.
                      </p>
                    </div>
                    <Link
                      to={`/learner/assessments/${selectedCourse.finalAssessmentId}`}
                      className="inline-flex shrink-0 justify-center rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800"
                    >
                      Take final MCQ
                    </Link>
                  </div>
                ) : selectedCourse.finalAssessmentId ? (
                  <div className="flex flex-wrap items-center gap-3 rounded-xl border border-blue-200 bg-blue-50 p-4">
                    <button
                      type="button"
                      disabled
                      className="inline-flex cursor-not-allowed items-center gap-2 rounded-lg bg-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-500"
                    >
                      <LockKeyhole size={16} />
                      Final assessment locked
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setLockMessage(
                          selectedCourse.lessons?.some(
                            (lesson) => !lesson.isCompleted
                          )
                            ? "Complete all course lessons before starting the final assessment."
                            : "Pass every required skill-level assessment before starting the final course assessment."
                        )
                      }
                      className="rounded-lg px-2 py-2 text-sm font-semibold text-blue-800 hover:bg-blue-100"
                    >
                      Why is it locked?
                    </button>
                  </div>
                ) : (
                  <div className="rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm leading-6 text-blue-800">
                    No final assessment has been published for this course.
                  </div>
                )}
              </div>
            </section>
          </div>
        ) : (
          <div className="grid gap-5 md:grid-cols-2 2xl:grid-cols-3">
            {courses.length === 0 ? (
              <div className="rounded-2xl border border-slate-100 bg-white p-6 shadow-sm md:col-span-2 2xl:col-span-3">
                <div className="flex items-start gap-3">
                  <div className="rounded-xl bg-blue-50 p-2.5 text-blue-600">
                    <BookOpen size={20} />
                  </div>
                  <div>
                    <h2 className="font-semibold text-[#17233F]">
                      No recommended courses yet
                    </h2>
                    <p className="mt-1 text-sm leading-6 text-slate-500">
                      Select a career goal and check that your courses have the
                      required CourseSkills mappings.
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              courses.map((course) => (
                <article
                  className="flex h-full flex-col rounded-2xl border border-slate-100 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md sm:p-6"
                  key={course.courseId}
                >
                  <div className="mb-4 flex items-start gap-3">
                    <div className="rounded-xl bg-indigo-50 p-2.5 text-[#5540F5]">
                      <BookOpen size={20} />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <h2 className="font-bold text-[#17233F]">
                          {course.courseName}
                        </h2>
                        {course.isCompleted && (
                          <span className="shrink-0 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                            Completed
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-sm leading-5 text-slate-500">
                        {course.description}
                      </p>
                    </div>
                  </div>

                  <div className="mb-4 grid grid-cols-2 gap-3">
                    <div className="rounded-xl bg-slate-50 p-3">
                      <p className="text-xs font-medium text-slate-400">
                        Difficulty
                      </p>
                      <p className="mt-1 text-sm font-semibold text-slate-700">
                        {course.difficulty}
                      </p>
                    </div>
                    <div className="rounded-xl bg-slate-50 p-3">
                      <p className="text-xs font-medium text-slate-400">
                        Duration
                      </p>
                      <p className="mt-1 text-sm font-semibold text-slate-700">
                        {course.durationHours} hours
                      </p>
                    </div>
                  </div>

                  <div className="mb-5">
                    <div className="mb-2 flex justify-between text-xs">
                      <span className="font-medium text-slate-500">
                        Lessons completed
                      </span>
                      <span className="font-semibold text-slate-700">
                        {course.completedLessons}/{course.totalLessons}
                      </span>
                    </div>
                    <div
                      className="h-2 overflow-hidden rounded-full bg-slate-100"
                      role="progressbar"
                      aria-valuenow={course.progressPercentage}
                      aria-valuemin="0"
                      aria-valuemax="100"
                    >
                      <div
                        className="h-full rounded-full bg-[#5540F5]"
                        style={{ width: `${course.progressPercentage}%` }}
                      />
                    </div>
                    <p className="mt-1.5 text-right text-xs text-slate-400">
                      {course.progressPercentage}% complete
                    </p>
                  </div>

                  <div className="mb-5 flex-1">
                    <h3 className="mb-2 text-sm font-semibold text-[#17233F]">
                      Skills to improve
                    </h3>
                    {course.skills?.length ? (
                      <div className="space-y-2">
                        {course.skills.map((skill) => (
                          <div
                            key={skill.skillId}
                            className="flex items-center justify-between gap-3 rounded-lg bg-[#F7F5FF] px-3 py-2"
                          >
                            <span className="text-sm font-medium text-slate-700">
                              {skill.skillName}
                            </span>
                            <span className="shrink-0 text-xs text-slate-500">
                              {skill.currentLevel} → {skill.requiredLevel}
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-sm text-slate-500">
                        No skill details available.
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    className="w-full rounded-xl bg-[#5540F5] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#4430DF]"
                    onClick={() => openCourse(course.courseId)}
                  >
                    Open course
                  </button>
                </article>
              ))
            )}
          </div>
        )}
      </div>
      {lockMessage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          role="presentation"
        >
          <section
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="assessment-lock-title"
            aria-describedby="assessment-lock-description"
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl"
          >
            <div className="flex items-start gap-3">
              <span className="rounded-xl bg-amber-100 p-2 text-amber-700">
                <AlertTriangle size={20} />
              </span>
              <div className="min-w-0 flex-1">
                <h2
                  id="assessment-lock-title"
                  className="text-lg font-bold text-[#17233F]"
                >
                  Assessment locked
                </h2>
                <p
                  id="assessment-lock-description"
                  className="mt-2 text-sm leading-6 text-slate-600"
                >
                  {lockMessage}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLockMessage("")}
                aria-label="Close assessment lock message"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X size={18} />
              </button>
            </div>
            <button
              type="button"
              onClick={() => setLockMessage("")}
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

export default LearningPath;
