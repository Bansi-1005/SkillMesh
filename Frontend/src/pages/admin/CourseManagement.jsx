import { useCallback, useEffect, useMemo, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import DashboardLayout from "../../components/DashboardLayout";

import {
  BookOpen,
  BookMarked,
  Plus,
  Search,
  Pencil,
  Trash2,
  RefreshCw,
  X,
  Clock,
  Eye,
  EyeOff,
  FileText,
  Layers,
  AlertCircle,
  CheckCircle2,
  Save,
  ChevronUp,
  ChevronDown,
  ArrowLeft,
  GraduationCap,
  ListChecks,
  Power,
} from "lucide-react";

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || "http://localhost:5182";

/* =====================================================
   API HELPER
===================================================== */

async function apiRequest(endpoint, options = {}) {
  const token = localStorage.getItem("skillmesh_token");

  if (!token) {
    throw new Error(
      "Authentication token is missing. Please log out and log in again."
    );
  }

  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      ...options.headers,
    },
  });

  if (response.status === 401) {
    throw new Error(
      "Your login session is invalid or expired. Please log out and log in again."
    );
  }

  if (response.status === 403) {
    throw new Error(
      "You do not have permission to perform this action. Admin access is required."
    );
  }

  if (response.status === 204) return null;

  const text = await response.text();
  let data = null;

  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }

  if (!response.ok) {
    const message =
      typeof data === "string"
        ? data
        : data?.message ||
          data?.Message ||
          data?.title ||
          data?.Title ||
          `Request failed (${response.status})`;

    throw new Error(message);
  }

  return data;
}

function getList(response) {
  if (Array.isArray(response)) return response;

  const list = response?.data ?? response?.Data ?? response;
  return Array.isArray(list) ? list : [];
}

/* =====================================================
   NORMALIZATION
===================================================== */

function normalizeSkill(skill) {
  return {
    skillId: Number(
      skill.skillId ?? skill.SkillId ?? skill.id ?? skill.Id
    ),
    skillName:
      skill.skillName ??
      skill.SkillName ??
      skill.name ??
      skill.Name ??
      "Unnamed skill",
  };
}

function normalizeLesson(lesson) {
  return {
    lessonId: Number(
      lesson.lessonId ?? lesson.LessonId ?? lesson.id ?? lesson.Id
    ),
    courseId: Number(lesson.courseId ?? lesson.CourseId),
    lessonTitle:
      lesson.lessonTitle ??
      lesson.LessonTitle ??
      lesson.title ??
      lesson.Title ??
      "",
    lessonContent:
      lesson.lessonContent ??
      lesson.LessonContent ??
      lesson.content ??
      lesson.Content ??
      "",
    displayOrder: Number(
      lesson.displayOrder ?? lesson.DisplayOrder ?? 1
    ),
    estimatedMinutes:
      lesson.estimatedMinutes ??
      lesson.EstimatedMinutes ??
      null,
    skillId: Number(lesson.skillId ?? lesson.SkillId ?? 0),
    skillName: lesson.skillName ?? lesson.SkillName ?? "",
    skillLevelId: Number(lesson.skillLevelId ?? lesson.SkillLevelId ?? 0),
    skillLevelName:
      lesson.skillLevelName ?? lesson.SkillLevelName ?? "",
    levelNumber: Number(lesson.levelNumber ?? lesson.LevelNumber ?? 0),
  };
}

function normalizeSkillLevel(level) {
  return {
    skillLevelId: Number(
      level.skillLevelId ?? level.SkillLevelId
    ),
    levelNumber: Number(level.levelNumber ?? level.LevelNumber),
    levelName: level.levelName ?? level.LevelName ?? "",
  };
}

function normalizeFinalAssessment(item) {
  return {
    assessmentVersionId: Number(
      item.assessmentVersionId ?? item.AssessmentVersionId
    ),
    assessmentName:
      item.assessmentName ?? item.AssessmentName ?? "",
  };
}

function getCourseLevelRange(difficulty) {
  if (difficulty === "Beginner") return [0, 1];
  if (difficulty === "Intermediate") return [2, 3];
  if (difficulty === "Advanced") return [4, 5];
  return [];
}

function normalizeCourse(course) {
  const rawSkills =
    course.skills ??
    course.Skills ??
    course.courseSkills ??
    course.CourseSkills ??
    [];

  const safeSkills = Array.isArray(rawSkills) ? rawSkills : [];

  const rawSkillIds =
    course.skillIds ??
    course.SkillIds ??
    safeSkills.map((item) =>
      typeof item === "object"
        ? item.skillId ?? item.SkillId
        : item
    );

  return {
    courseId: Number(
      course.courseId ??
        course.CourseId ??
        course.id ??
        course.Id
    ),
    courseName:
      course.courseName ??
      course.CourseName ??
      course.name ??
      course.Name ??
      "",
    description:
      course.description ?? course.Description ?? "",
    difficulty:
      course.difficulty ?? course.Difficulty ?? "Beginner",
    durationHours:
      course.durationHours ?? course.DurationHours ?? "",
    isPublished: Boolean(
      course.isPublished ?? course.IsPublished ?? false
    ),
    finalAssessmentVersionId:
      course.finalAssessmentVersionId ??
      course.FinalAssessmentVersionId ??
      "",
    skillIds: Array.isArray(rawSkillIds)
      ? rawSkillIds.map(Number).filter(Number.isFinite)
      : [],
    skills: safeSkills
      .filter((item) => item && typeof item === "object")
      .map(normalizeSkill),
  };
}

/* =====================================================
   REUSABLE UI COMPONENTS
===================================================== */

function FieldLabel({ children }) {
  return (
    <label className="mb-2 block text-sm font-semibold text-[#293B60]">
      {children}
    </label>
  );
}

function StatusBadge({ published }) {
  return published ? (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700">
      <CheckCircle2 size={14} />
      Published
    </span>
  ) : (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-700">
      <FileText size={14} />
      Draft
    </span>
  );
}

function DifficultyBadge({ difficulty }) {
  const styles = {
    Beginner: "bg-emerald-50 text-emerald-700",
    Intermediate: "bg-amber-50 text-amber-700",
    Advanced: "bg-rose-50 text-rose-700",
  };

  return (
    <span
      className={`inline-flex rounded-lg px-3 py-1.5 text-xs font-semibold ${
        styles[difficulty] || "bg-indigo-50 text-indigo-700"
      }`}
    >
      {difficulty}
    </span>
  );
}

function ActionButton({
  onClick,
  title,
  children,
  color = "slate",
  disabled = false,
}) {
  const colors = {
    slate: "text-slate-600 hover:bg-slate-100",
    indigo: "text-[#5540F5] hover:bg-indigo-50",
    green: "text-emerald-600 hover:bg-emerald-50",
    red: "text-red-500 hover:bg-red-50",
    amber: "text-amber-600 hover:bg-amber-50",
  };

  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      disabled={disabled}
      onClick={onClick}
      className={`rounded-lg p-2 transition disabled:cursor-not-allowed disabled:opacity-30 ${colors[color]}`}
    >
      {children}
    </button>
  );
}

function MarkdownPreview({ content }) {
  const hasContent = Boolean(content?.trim());

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
      {!hasContent ? (
        <div className="flex min-h-[250px] items-center justify-center p-8 text-center">
          <div>
            <FileText size={36} className="mx-auto text-slate-300" />
            <p className="mt-3 text-sm text-slate-400">
              No lesson content available.
            </p>
          </div>
        </div>
      ) : (
        <article className="markdown-content max-w-none break-words px-5 py-6 sm:px-8 sm:py-8">
          <ReactMarkdown
            remarkPlugins={[remarkGfm]}
            components={{
              h1: ({ children }) => (
                <h1 className="mb-5 mt-2 border-b border-slate-200 pb-3 text-2xl font-extrabold leading-tight text-[#111D3A] sm:text-3xl">
                  {children}
                </h1>
              ),
              h2: ({ children }) => (
                <h2 className="mb-3 mt-9 border-b border-slate-100 pb-2 text-xl font-bold text-[#17233F] sm:text-2xl">
                  {children}
                </h2>
              ),
              h3: ({ children }) => (
                <h3 className="mb-3 mt-7 text-lg font-bold text-[#293B60]">
                  {children}
                </h3>
              ),
              h4: ({ children }) => (
                <h4 className="mb-2 mt-5 text-base font-bold text-[#293B60]">
                  {children}
                </h4>
              ),
              p: ({ children }) => (
                <p className="mb-5 text-[15px] leading-8 text-slate-700">
                  {children}
                </p>
              ),
              strong: ({ children }) => (
                <strong className="font-bold text-[#17233F]">
                  {children}
                </strong>
              ),
              em: ({ children }) => (
                <em className="italic text-slate-700">{children}</em>
              ),
              ul: ({ children }) => (
                <ul className="mb-6 ml-2 list-disc space-y-2.5 pl-6 text-[15px] leading-7 text-slate-700 marker:text-[#5540F5]">
                  {children}
                </ul>
              ),
              ol: ({ children }) => (
                <ol className="mb-6 ml-2 list-decimal space-y-2.5 pl-6 text-[15px] leading-7 text-slate-700 marker:font-bold marker:text-[#5540F5]">
                  {children}
                </ol>
              ),
              li: ({ children }) => <li className="pl-1">{children}</li>,
              blockquote: ({ children }) => (
                <blockquote className="my-6 rounded-r-xl border-l-4 border-[#5540F5] bg-indigo-50/70 px-5 py-4 text-[15px] leading-7 text-[#293B60]">
                  {children}
                </blockquote>
              ),
              a: ({ children, ...props }) => (
                <a
                  {...props}
                  target="_blank"
                  rel="noreferrer"
                  className="font-semibold text-[#5540F5] underline underline-offset-4 hover:text-[#293B60]"
                >
                  {children}
                </a>
              ),
              hr: () => <hr className="my-8 border-slate-200" />,
              table: ({ children }) => (
                <div className="my-6 overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full min-w-[500px] border-collapse text-left text-sm">
                    {children}
                  </table>
                </div>
              ),
              thead: ({ children }) => (
                <thead className="bg-[#111D3A] text-white">
                  {children}
                </thead>
              ),
              tbody: ({ children }) => (
                <tbody className="divide-y divide-slate-100">
                  {children}
                </tbody>
              ),
              tr: ({ children }) => (
                <tr className="even:bg-slate-50">{children}</tr>
              ),
              th: ({ children }) => (
                <th className="px-4 py-3 font-semibold">{children}</th>
              ),
              td: ({ children }) => (
                <td className="px-4 py-3 leading-6 text-slate-700">
                  {children}
                </td>
              ),
              pre: ({ children }) => (
                <pre className="my-6 overflow-x-auto rounded-xl border border-slate-700 bg-[#111D3A] p-5 text-sm leading-7 text-slate-100 shadow-sm">
                  {children}
                </pre>
              ),
              code: ({ children, className }) =>
                className ? (
                  <code className="font-mono text-[13px] text-slate-100">
                    {children}
                  </code>
                ) : (
                  <code className="rounded-md bg-indigo-50 px-1.5 py-1 font-mono text-[13px] font-semibold text-[#5540F5]">
                    {children}
                  </code>
                ),
            }}
          >
            {content}
          </ReactMarkdown>
        </article>
      )}
    </div>
  );
}

/* =====================================================
   MAIN COMPONENT
===================================================== */

export default function CourseManagement() {
  const [courses, setCourses] = useState([]);
  const [skills, setSkills] = useState([]);
  const [skillLevels, setSkillLevels] = useState([]);
  const [finalAssessments, setFinalAssessments] = useState([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [lessonSaving, setLessonSaving] = useState(false);
  const [lessonLoading, setLessonLoading] = useState(false);
  const [courseDetailLoading, setCourseDetailLoading] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [search, setSearch] = useState("");
  const [difficultyFilter, setDifficultyFilter] = useState("All");
  const [statusFilter, setStatusFilter] = useState("All");

  const [courseModalOpen, setCourseModalOpen] = useState(false);
  const [editingCourse, setEditingCourse] = useState(null);
  const [viewCourse, setViewCourse] = useState(null);
  const [viewCourseLessons, setViewCourseLessons] = useState([]);

  const [courseForm, setCourseForm] = useState({
    courseName: "",
    description: "",
    difficulty: "Beginner",
    durationHours: "",
    skillIds: [],
    finalAssessmentVersionId: "",
  });

  const [lessonCourse, setLessonCourse] = useState(null);
  const [lessons, setLessons] = useState([]);

  const [lessonFormOpen, setLessonFormOpen] = useState(false);
  const [editingLesson, setEditingLesson] = useState(null);
  const [lessonForm, setLessonForm] = useState({
    lessonTitle: "",
    lessonContent: "",
    displayOrder: 1,
    estimatedMinutes: "",
    skillId: "",
    skillLevelId: "",
  });

  const [lessonTab, setLessonTab] = useState("write");
  const [viewLesson, setViewLesson] = useState(null);

  // One confirmation dialog handles all destructive/status actions.
  const [confirmAction, setConfirmAction] = useState(null);
  const [actionSaving, setActionSaving] = useState(false);

  const [busyCourseId, setBusyCourseId] = useState(null);
  const [busyLessonId, setBusyLessonId] = useState(null);
  const [reordering, setReordering] = useState(false);

  const inputClass =
    "w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-[#5540F5] focus:ring-4 focus:ring-indigo-100";
  const [minimumCourseLevel, maximumCourseLevel] = getCourseLevelRange(
    lessonCourse?.difficulty
  );
  const lessonLevelOptions = skillLevels.filter(
    (level) =>
      level.levelNumber >= minimumCourseLevel &&
      level.levelNumber <= maximumCourseLevel
  );

  /* =====================================================
     NOTIFICATIONS
  ===================================================== */

  function showSuccess(message) {
    setSuccess(message);
    window.setTimeout(() => {
      setSuccess((current) => (current === message ? "" : current));
    }, 3500);
  }

  /* =====================================================
     LOAD COURSES AND SKILLS
  ===================================================== */

  const loadData = useCallback(async ({ showLoader = true } = {}) => {
    try {
      if (showLoader) setLoading(true);
      setError("");

      const [
        courseResponse,
        skillResponse,
        levelResponse,
        assessmentResponse,
      ] = await Promise.all([
        apiRequest("/api/Course"),
        apiRequest("/api/Course/skills"),
        apiRequest("/api/SkillLevel"),
        apiRequest("/api/Course/final-assessments"),
      ]);

      const courseList = getList(courseResponse).map(normalizeCourse);
      const skillList = getList(skillResponse)
        .map(normalizeSkill)
        .filter((item) => Number.isFinite(item.skillId));
      const levelList = getList(levelResponse)
        .map(normalizeSkillLevel)
        .filter((item) => Number.isFinite(item.skillLevelId));
      const assessmentList = getList(assessmentResponse)
        .map(normalizeFinalAssessment)
        .filter((item) => Number.isFinite(item.assessmentVersionId));

      setCourses(courseList);
      setSkills(skillList);
      setSkillLevels(levelList);
      setFinalAssessments(assessmentList);

      return courseList;
    } catch (err) {
      setError(`Unable to load courses: ${err.message}`);
      throw err;
    } finally {
      if (showLoader) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData().catch(() => {});
  }, [loadData]);

  /* =====================================================
     LOAD LESSONS
  ===================================================== */

  async function fetchLessons(courseId) {
    const response = await apiRequest(
      `/api/Course/${courseId}/lessons`
    );

    return getList(response)
      .map(normalizeLesson)
      .sort((a, b) => a.displayOrder - b.displayOrder);
  }

  async function refreshLessonViews(courseId) {
    const updatedLessons = await fetchLessons(courseId);

    if (lessonCourse?.courseId === courseId) {
      setLessons(updatedLessons);
    }

    if (viewCourse?.courseId === courseId) {
      setViewCourseLessons(updatedLessons);
    }

    if (viewLesson) {
      const updatedViewedLesson = updatedLessons.find(
        (item) => item.lessonId === viewLesson.lessonId
      );

      if (updatedViewedLesson) {
        setViewLesson(updatedViewedLesson);
      } else {
        setViewLesson(null);
      }
    }

    return updatedLessons;
  }

  /* =====================================================
     COURSE FORM
  ===================================================== */

  function openCreateCourse() {
    setEditingCourse(null);
    setCourseForm({
      courseName: "",
      description: "",
      difficulty: "Beginner",
      durationHours: "",
      skillIds: [],
      finalAssessmentVersionId: "",
    });
    setCourseModalOpen(true);
    setError("");
  }

  async function openEditCourse(course) {
    try {
      setError("");

      const response = await apiRequest(
        `/api/Course/${course.courseId}`
      );

      const detailedCourse = normalizeCourse(
        response?.data ?? response?.Data ?? response
      );

      setEditingCourse(course);
      setCourseForm({
        courseName: detailedCourse.courseName,
        description: detailedCourse.description,
        difficulty: detailedCourse.difficulty,
        durationHours: detailedCourse.durationHours ?? "",
        skillIds: detailedCourse.skillIds,
        finalAssessmentVersionId:
          detailedCourse.finalAssessmentVersionId ?? "",
      });

      setCourseModalOpen(true);
    } catch (err) {
      setError(`Unable to load course details: ${err.message}`);
    }
  }

  function toggleSkill(skillId) {
    setCourseForm((previous) => ({
      ...previous,
      skillIds: previous.skillIds.includes(skillId)
        ? previous.skillIds.filter((id) => id !== skillId)
        : [...previous.skillIds, skillId],
    }));
  }

  async function saveCourse(event) {
    event.preventDefault();

    if (!courseForm.courseName.trim()) {
      setError("Please enter a course name.");
      return;
    }

    if (courseForm.skillIds.length === 0) {
      setError("Please select at least one related skill.");
      return;
    }

    try {
      setSaving(true);
      setError("");

      const payload = {
        courseName: courseForm.courseName.trim(),
        description: courseForm.description.trim(),
        difficulty: courseForm.difficulty,
        durationHours: courseForm.durationHours
          ? Number(courseForm.durationHours)
          : null,
        skillIds: courseForm.skillIds,
      };

      let courseId = editingCourse?.courseId;

      if (editingCourse) {
        await apiRequest(
          `/api/Course/${editingCourse.courseId}`,
          {
            method: "PUT",
            body: JSON.stringify(payload),
          }
        );

      } else {
        const created = await apiRequest("/api/Course", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        courseId = created?.courseId ?? created?.CourseId;
      }

      if (!courseId) {
        throw new Error("The API did not return the saved course ID.");
      }

      await apiRequest(`/api/Course/${courseId}/final-assessment`, {
        method: "PUT",
        body: JSON.stringify({
          assessmentVersionId: courseForm.finalAssessmentVersionId
            ? Number(courseForm.finalAssessmentVersionId)
            : null,
        }),
      });

      showSuccess(
        editingCourse ? "Course updated successfully." : "Course created successfully."
      );
      setCourseModalOpen(false);
      setEditingCourse(null);
      await loadData({ showLoader: false });
    } catch (err) {
      setError(`Unable to save course: ${err.message}`);
    } finally {
      setSaving(false);
    }
  }

  /* =====================================================
     COURSE DETAILS
  ===================================================== */

  async function openCourseDetails(course) {
    setViewCourse(course);
    setViewCourseLessons([]);
    setCourseDetailLoading(true);
    setError("");

    try {
      const [detailResponse, lessonList] = await Promise.all([
        apiRequest(`/api/Course/${course.courseId}`),
        fetchLessons(course.courseId),
      ]);

      const detail = normalizeCourse(
        detailResponse?.data ??
          detailResponse?.Data ??
          detailResponse
      );

      setViewCourse({ ...course, ...detail });
      setViewCourseLessons(lessonList);
    } catch (err) {
      setError(`Unable to load course details: ${err.message}`);
    } finally {
      setCourseDetailLoading(false);
    }
  }

  /* =====================================================
     CONFIRMATION DIALOG HELPERS
  ===================================================== */

  function askPublish(course) {
    setConfirmAction({
      type: "publish",
      course,
      title: "Publish Course?",
      message: `Are you sure you want to publish "${course.courseName}"? Learners may be able to access this course.`,
      confirmText: "Publish Course",
      confirmColor: "bg-[#5540F5] hover:bg-[#4530DF]",
      icon: Power,
    });
  }

  function askUnpublish(course) {
    setConfirmAction({
      type: "unpublish",
      course,
      title: "Unpublish Course?",
      message: `Are you sure you want to unpublish "${course.courseName}"? Learners may no longer be able to access it.`,
      confirmText: "Unpublish Course",
      confirmColor: "bg-amber-600 hover:bg-amber-700",
      icon: EyeOff,
    });
  }

  function askDeleteCourse(course) {
    setConfirmAction({
      type: "deleteCourse",
      course,
      title: "Delete Course?",
      message: `Are you sure you want to delete "${course.courseName}"? Its lessons and related course-skill mappings may also be deleted depending on your database relationships.`,
      confirmText: "Delete Course",
      confirmColor: "bg-red-600 hover:bg-red-700",
      icon: Trash2,
    });
  }

  function askDeleteLesson(lesson) {
    setConfirmAction({
      type: "deleteLesson",
      lesson,
      title: "Delete Lesson?",
      message: `Are you sure you want to delete "${lesson.lessonTitle}"? This action cannot be undone.`,
      confirmText: "Delete Lesson",
      confirmColor: "bg-red-600 hover:bg-red-700",
      icon: Trash2,
    });
  }

  /* =====================================================
     EXECUTE CONFIRMED ACTION
  ===================================================== */

  async function executeConfirmedAction() {
    if (!confirmAction || actionSaving) return;

    const action = confirmAction;

    try {
      setActionSaving(true);
      setError("");

      if (action.type === "publish" || action.type === "unpublish") {
        const course = action.course;
        const newStatus = action.type === "publish";

        setBusyCourseId(course.courseId);

        if (newStatus) {
          const courseLessons = await fetchLessons(course.courseId);

          if (courseLessons.length === 0) {
            setError(
              "Add at least one lesson before publishing this course."
            );
            setConfirmAction(null);
            return;
          }
        }

        await apiRequest(
          `/api/Course/${course.courseId}/publish?value=${newStatus}`,
          { method: "PUT" }
        );

        setCourses((previous) =>
          previous.map((item) =>
            item.courseId === course.courseId
              ? { ...item, isPublished: newStatus }
              : item
          )
        );

        setViewCourse((previous) =>
          previous?.courseId === course.courseId
            ? { ...previous, isPublished: newStatus }
            : previous
        );

        showSuccess(
          newStatus
            ? "Course published successfully."
            : "Course unpublished successfully."
        );
      }

      if (action.type === "deleteCourse") {
        const course = action.course;

        await apiRequest(`/api/Course/${course.courseId}`, {
          method: "DELETE",
        });

        setCourses((previous) =>
          previous.filter((item) => item.courseId !== course.courseId)
        );

        if (viewCourse?.courseId === course.courseId) {
          setViewCourse(null);
          setViewCourseLessons([]);
        }

        if (lessonCourse?.courseId === course.courseId) {
          setLessonCourse(null);
          setLessons([]);
          setLessonFormOpen(false);
          setViewLesson(null);
        }

        showSuccess("Course deleted successfully.");
      }

      if (action.type === "deleteLesson") {
        const lesson = action.lesson;
        const courseId = lessonCourse?.courseId;

        setBusyLessonId(lesson.lessonId);

        await apiRequest(`/api/Course/lessons/${lesson.lessonId}`, {
          method: "DELETE",
        });

        if (courseId) {
          const updatedLessons = await fetchLessons(courseId);
          setLessons(updatedLessons);

          if (viewCourse?.courseId === courseId) {
            setViewCourseLessons(updatedLessons);
          }
        }

        if (viewLesson?.lessonId === lesson.lessonId) {
          setViewLesson(null);
        }

        showSuccess("Lesson deleted successfully.");
      }

      setConfirmAction(null);

      // Update data without reloading or navigating away from the page.
      if (action.type === "deleteCourse") {
        await loadData({ showLoader: false });
      }
    } catch (err) {
      setError(`Unable to complete action: ${err.message}`);
    } finally {
      setActionSaving(false);
      setBusyCourseId(null);
      setBusyLessonId(null);
    }
  }

  /* =====================================================
     OPEN LESSON MANAGEMENT
  ===================================================== */

  async function openLessons(course) {
    setLessonCourse(course);
    setLessonFormOpen(false);
    setEditingLesson(null);
    setViewLesson(null);
    setLessons([]);
    setError("");

    try {
      setLessonLoading(true);
      const lessonList = await fetchLessons(course.courseId);
      setLessons(lessonList);
    } catch (err) {
      setError(`Unable to load lessons: ${err.message}`);
    } finally {
      setLessonLoading(false);
    }
  }

  /* =====================================================
     LESSON FORM
  ===================================================== */

  function openAddLesson() {
    setEditingLesson(null);

    const nextOrder =
      lessons.length > 0
        ? Math.max(...lessons.map((item) => item.displayOrder)) + 1
        : 1;

    setLessonForm({
      lessonTitle: "",
      lessonContent: "",
      displayOrder: nextOrder,
      estimatedMinutes: "",
      skillId: lessonCourse?.skillIds?.[0]?.toString() ?? "",
      skillLevelId:
        lessonLevelOptions[0]?.skillLevelId?.toString() ?? "",
    });

    setLessonTab("write");
    setLessonFormOpen(true);
    setViewLesson(null);
    setError("");
  }

  function openEditLesson(lesson) {
    setEditingLesson(lesson);

    setLessonForm({
      lessonTitle: lesson.lessonTitle,
      lessonContent: lesson.lessonContent,
      displayOrder: lesson.displayOrder,
      estimatedMinutes: lesson.estimatedMinutes ?? "",
      skillId: lesson.skillId ? String(lesson.skillId) : "",
      skillLevelId: lesson.skillLevelId
        ? String(lesson.skillLevelId)
        : "",
    });

    setLessonTab("write");
    setLessonFormOpen(true);
    setViewLesson(null);
    setError("");
  }

  async function saveLesson(event) {
    event.preventDefault();

    if (!lessonCourse) return;

    if (!lessonForm.lessonTitle.trim()) {
      setError("Please enter a lesson title.");
      return;
    }

    if (!lessonForm.lessonContent.trim()) {
      setError("Please enter lesson content.");
      return;
    }

    if (!lessonForm.skillId || !lessonForm.skillLevelId) {
      setError("Select the skill and skill level this lesson teaches.");
      return;
    }

    const displayOrder = Number(lessonForm.displayOrder);
    const estimatedMinutes = lessonForm.estimatedMinutes
      ? Number(lessonForm.estimatedMinutes)
      : null;

    if (
      !Number.isInteger(displayOrder) ||
      displayOrder < 1 ||
      displayOrder > 1000
    ) {
      setError("Lesson order must be between 1 and 1000.");
      return;
    }

    if (
      estimatedMinutes !== null &&
      (!Number.isInteger(estimatedMinutes) ||
        estimatedMinutes < 1 ||
        estimatedMinutes > 10000)
    ) {
      setError("Estimated minutes must be between 1 and 10000.");
      return;
    }

    try {
      setLessonSaving(true);
      setError("");

      const payload = {
        lessonTitle: lessonForm.lessonTitle.trim(),
        lessonContent: lessonForm.lessonContent,
        displayOrder,
        estimatedMinutes,
        skillId: Number(lessonForm.skillId),
        skillLevelId: Number(lessonForm.skillLevelId),
      };

      if (editingLesson) {
        await apiRequest(
          `/api/Course/lessons/${editingLesson.lessonId}`,
          {
            method: "PUT",
            body: JSON.stringify(payload),
          }
        );

        showSuccess("Lesson updated successfully.");
      } else {
        await apiRequest(
          `/api/Course/${lessonCourse.courseId}/lessons`,
          {
            method: "POST",
            body: JSON.stringify(payload),
          }
        );

        showSuccess("Lesson added successfully.");
      }

      const updatedLessons = await fetchLessons(lessonCourse.courseId);

      setLessons(updatedLessons);

      if (viewCourse?.courseId === lessonCourse.courseId) {
        setViewCourseLessons(updatedLessons);
      }

      setLessonFormOpen(false);
      setEditingLesson(null);
      setViewLesson(null);

      await loadData({ showLoader: false });
    } catch (err) {
      setError(`Unable to save lesson: ${err.message}`);
    } finally {
      setLessonSaving(false);
    }
  }

  /* =====================================================
     REORDER LESSONS
  ===================================================== */

  async function moveLesson(lesson, direction) {
    if (reordering || !lessonCourse) return;

    const sorted = [...lessons].sort(
      (a, b) => a.displayOrder - b.displayOrder
    );

    const index = sorted.findIndex(
      (item) => item.lessonId === lesson.lessonId
    );

    const targetIndex = index + direction;

    if (
      index < 0 ||
      targetIndex < 0 ||
      targetIndex >= sorted.length
    ) {
      return;
    }

    const first = sorted[index];
    const second = sorted[targetIndex];

    const usedOrders = new Set(
      sorted.map((item) => item.displayOrder)
    );

    let temporaryOrder = null;

    for (let candidate = 1000; candidate >= 1; candidate--) {
      if (!usedOrders.has(candidate)) {
        temporaryOrder = candidate;
        break;
      }
    }

    if (temporaryOrder === null) {
      setError(
        "Cannot safely reorder these lessons because no unused display order is available. A backend reorder endpoint is needed."
      );
      return;
    }

    const updateLesson = (item, order) =>
      apiRequest(`/api/Course/lessons/${item.lessonId}`, {
        method: "PUT",
        body: JSON.stringify({
          lessonTitle: item.lessonTitle,
          lessonContent: item.lessonContent,
          displayOrder: order,
          estimatedMinutes: item.estimatedMinutes || null,
          skillId: item.skillId,
          skillLevelId: item.skillLevelId,
        }),
      });

    try {
      setReordering(true);
      setError("");

      await updateLesson(first, temporaryOrder);
      await updateLesson(second, first.displayOrder);
      await updateLesson(first, second.displayOrder);

      const updatedLessons = await fetchLessons(lessonCourse.courseId);
      setLessons(updatedLessons);

      if (viewCourse?.courseId === lessonCourse.courseId) {
        setViewCourseLessons(updatedLessons);
      }

      showSuccess("Lesson order updated.");
    } catch (err) {
      setError(`Unable to reorder lessons: ${err.message}`);

      try {
        const updatedLessons = await fetchLessons(lessonCourse.courseId);
        setLessons(updatedLessons);
      } catch {
        // Keep the current list if refreshing fails.
      }
    } finally {
      setReordering(false);
    }
  }

  /* =====================================================
     FILTERS AND COUNTS
  ===================================================== */

  const publishedCount = courses.filter(
    (course) => course.isPublished
  ).length;

  const draftCount = courses.length - publishedCount;

  const filteredCourses = useMemo(() => {
    return courses.filter((course) => {
      const searchText = search.toLowerCase();

      const matchesSearch =
        course.courseName.toLowerCase().includes(searchText) ||
        course.description.toLowerCase().includes(searchText);

      const matchesDifficulty =
        difficultyFilter === "All" ||
        course.difficulty === difficultyFilter;

      const matchesStatus =
        statusFilter === "All" ||
        (statusFilter === "Published" && course.isPublished) ||
        (statusFilter === "Draft" && !course.isPublished);

      return (
        matchesSearch &&
        matchesDifficulty &&
        matchesStatus
      );
    });
  }, [courses, search, difficultyFilter, statusFilter]);

  const sortedLessons = [...lessons].sort(
    (a, b) => a.displayOrder - b.displayOrder
  );

  /* =====================================================
     PAGE UI
  ===================================================== */

  return (
    <DashboardLayout>
      <div className="min-h-screen bg-[#F4F6FB] px-4 py-6 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-7xl">

          {/* PAGE HEADER */}

          <div className="mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div className="flex items-center gap-4">
              <div className="rounded-2xl bg-[#111D3A] p-3.5 text-white shadow-lg shadow-slate-900/10">
                <BookOpen size={25} />
              </div>

              <div>
                <h1 className="text-2xl font-extrabold tracking-tight text-[#111D3A] sm:text-3xl">
                  Course Management
                </h1>
                <p className="mt-1 text-sm text-slate-500">
                  Create courses and manage structured learning content.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => loadData()}
                disabled={loading}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-[#293B60] shadow-sm transition hover:bg-slate-50 disabled:opacity-60"
              >
                <RefreshCw
                  size={16}
                  className={loading ? "animate-spin" : ""}
                />
                Refresh
              </button>

              <button
                type="button"
                onClick={openCreateCourse}
                className="inline-flex items-center gap-2 rounded-xl bg-[#5540F5] px-5 py-3 text-sm font-semibold text-white shadow-md shadow-indigo-500/20 transition hover:bg-[#4530DF]"
              >
                <Plus size={17} />
                Create Course
              </button>
            </div>
          </div>

          {/* ALERTS */}

          {error && (
            <div className="mb-5 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
              <AlertCircle size={19} className="mt-0.5 shrink-0" />
              <span className="whitespace-pre-wrap">{error}</span>
              <button
                type="button"
                onClick={() => setError("")}
                className="ml-auto"
              >
                <X size={17} />
              </button>
            </div>
          )}

          {success && (
            <div className="mb-5 flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700">
              <CheckCircle2 size={19} />
              {success}
              <button
                type="button"
                onClick={() => setSuccess("")}
                className="ml-auto"
              >
                <X size={17} />
              </button>
            </div>
          )}

          {/* SUMMARY CARDS */}

          <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {[
              {
                label: "Total Courses",
                value: courses.length,
                icon: BookOpen,
                style: "bg-indigo-50 text-[#5540F5]",
              },
              {
                label: "Published Courses",
                value: publishedCount,
                icon: CheckCircle2,
                style: "bg-emerald-50 text-emerald-600",
              },
              {
                label: "Draft Courses",
                value: draftCount,
                icon: FileText,
                style: "bg-amber-50 text-amber-600",
              },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-slate-500">
                      {item.label}
                    </p>
                    <p className="mt-2 text-3xl font-extrabold text-[#111D3A]">
                      {item.value}
                    </p>
                  </div>
                  <div className={`rounded-2xl p-3.5 ${item.style}`}>
                    <item.icon size={23} />
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* SEARCH AND FILTERS */}

          <div className="mb-5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-[1fr_210px_180px]">
              <div className="relative">
                <Search
                  size={18}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search by course name or description..."
                  className={`${inputClass} pl-10`}
                />
              </div>

              <select
                value={difficultyFilter}
                onChange={(e) => setDifficultyFilter(e.target.value)}
                className={inputClass}
              >
                <option value="All">All difficulties</option>
                <option value="Beginner">Beginner</option>
                <option value="Intermediate">Intermediate</option>
                <option value="Advanced">Advanced</option>
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className={inputClass}
              >
                <option value="All">All statuses</option>
                <option value="Published">Published</option>
                <option value="Draft">Draft</option>
              </select>
            </div>
          </div>

          {/* COURSE TABLE */}

          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-col justify-between gap-2 border-b border-slate-100 px-5 py-5 sm:flex-row sm:items-center">
              <div>
                <h2 className="font-bold text-[#111D3A]">All Courses</h2>
                <p className="mt-1 text-xs text-slate-500">
                  {filteredCourses.length} course(s) found
                </p>
              </div>
              <span className="text-xs font-medium text-slate-400">
                Manage course content and publication
              </span>
            </div>

            {loading ? (
              <div className="flex items-center justify-center gap-3 py-16 text-slate-500">
                <RefreshCw className="animate-spin" size={20} />
                Loading courses...
              </div>
            ) : filteredCourses.length === 0 ? (
              <div className="px-5 py-16 text-center">
                <BookOpen className="mx-auto text-slate-300" size={42} />
                <h3 className="mt-3 font-semibold text-[#111D3A]">
                  No courses found
                </h3>
                <p className="mt-1 text-sm text-slate-500">
                  Create your first course or change your filters.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[1050px] text-left text-sm">
                  <thead className="bg-[#F7F8FC] text-xs uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-5 py-4">Course</th>
                      <th className="px-5 py-4">Difficulty</th>
                      <th className="px-5 py-4">Duration</th>
                      <th className="px-5 py-4">Status</th>
                      <th className="px-5 py-4 text-right">Actions</th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-100">
                    {filteredCourses.map((course) => (
                      <tr
                        key={course.courseId}
                        className="transition hover:bg-[#F8F9FF]"
                      >
                        <td className="max-w-[370px] px-5 py-4">
                          <p className="font-bold text-[#111D3A]">
                            {course.courseName}
                          </p>
                          <p className="mt-1 line-clamp-2 text-xs leading-5 text-slate-500">
                            {course.description || "No description"}
                          </p>
                        </td>

                        <td className="px-5 py-4">
                          <DifficultyBadge difficulty={course.difficulty} />
                        </td>

                        <td className="px-5 py-4 text-slate-600">
                          {course.durationHours
                            ? `${course.durationHours} hours`
                            : "—"}
                        </td>

                        <td className="px-5 py-4">
                          <StatusBadge published={course.isPublished} />
                        </td>

                        <td className="px-5 py-4">
                          <div className="flex items-center justify-end gap-1.5">
                            <ActionButton
                              title="View course details"
                              color="green"
                              onClick={() => openCourseDetails(course)}
                            >
                              <Eye size={17} />
                            </ActionButton>

                            <ActionButton
                              title="Manage lessons"
                              color="indigo"
                              onClick={() => openLessons(course)}
                            >
                              <BookMarked size={17} />
                            </ActionButton>

                            <ActionButton
                              title="Edit course"
                              onClick={() => openEditCourse(course)}
                            >
                              <Pencil size={17} />
                            </ActionButton>

                            <ActionButton
                              title="Delete course"
                              color="red"
                              onClick={() => askDeleteCourse(course)}
                            >
                              <Trash2 size={17} />
                            </ActionButton>
                          </div>

                          <div className="mt-2 flex justify-end">
                            <button
                              type="button"
                              disabled={busyCourseId === course.courseId}
                              onClick={() =>
                                course.isPublished
                                  ? askUnpublish(course)
                                  : askPublish(course)
                              }
                              className={`inline-flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-60 ${
                                course.isPublished
                                  ? "border border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100"
                                  : "bg-[#5540F5] text-white shadow-sm hover:bg-[#4530DF]"
                              }`}
                            >
                              {busyCourseId === course.courseId ? (
                                <RefreshCw size={14} className="animate-spin" />
                              ) : course.isPublished ? (
                                <EyeOff size={14} />
                              ) : (
                                <Power size={14} />
                              )}

                              {course.isPublished ? "Unpublish" : "Publish"}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* CREATE / EDIT COURSE MODAL */}

        {courseModalOpen && (
          <div className="fixed inset-0 z-[80] flex items-center justify-center overflow-y-auto bg-[#111D3A]/60 p-4 backdrop-blur-sm">
            <div className="my-auto max-h-[95vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white shadow-2xl">
              <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-100 bg-white px-6 py-5">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-[#5540F5]">
                    Course configuration
                  </p>
                  <h2 className="mt-1 text-xl font-extrabold text-[#111D3A]">
                    {editingCourse ? "Edit Course" : "Create New Course"}
                  </h2>
                </div>

                <button
                  type="button"
                  onClick={() => setCourseModalOpen(false)}
                  className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"
                >
                  <X size={20} />
                </button>
              </div>

              <form onSubmit={saveCourse} className="space-y-5 p-6">
                <div>
                  <FieldLabel>Course Name *</FieldLabel>
                  <input
                    required
                    maxLength={200}
                    value={courseForm.courseName}
                    onChange={(e) =>
                      setCourseForm((previous) => ({
                        ...previous,
                        courseName: e.target.value,
                      }))
                    }
                    placeholder="e.g. Python for Data Analysis"
                    className={inputClass}
                  />
                </div>

                <div>
                  <FieldLabel>Description</FieldLabel>
                  <textarea
                    rows={3}
                    maxLength={2000}
                    value={courseForm.description}
                    onChange={(e) =>
                      setCourseForm((previous) => ({
                        ...previous,
                        description: e.target.value,
                      }))
                    }
                    placeholder="Explain what learners will learn..."
                    className={inputClass}
                  />
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <FieldLabel>Difficulty *</FieldLabel>
                    <select
                      value={courseForm.difficulty}
                      onChange={(e) =>
                        setCourseForm((previous) => ({
                          ...previous,
                          difficulty: e.target.value,
                        }))
                      }
                      className={inputClass}
                    >
                      <option value="Beginner">Beginner</option>
                      <option value="Intermediate">Intermediate</option>
                      <option value="Advanced">Advanced</option>
                    </select>
                  </div>

                  <div>
                    <FieldLabel>Duration (hours)</FieldLabel>
                    <input
                      type="number"
                      min="0.1"
                      step="0.1"
                      value={courseForm.durationHours}
                      onChange={(e) =>
                        setCourseForm((previous) => ({
                          ...previous,
                          durationHours: e.target.value,
                        }))
                      }
                      placeholder="e.g. 5"
                      className={inputClass}
                    />
                  </div>
                </div>

                <div>
                  <FieldLabel>Related Skills *</FieldLabel>
                  <p className="mb-3 text-xs text-slate-500">
                    Select at least one skill. The first selected skill will
                    be treated as the primary skill.
                  </p>

                  {skills.length === 0 ? (
                    <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-700">
                      No skills were returned by the API. Add skills first.
                    </div>
                  ) : (
                    <div className="grid max-h-48 grid-cols-1 gap-2 overflow-y-auto rounded-xl border border-slate-200 p-3 sm:grid-cols-2">
                      {skills.map((skill) => (
                        <label
                          key={skill.skillId}
                          className="flex cursor-pointer items-center gap-2 rounded-lg p-2 text-sm transition hover:bg-indigo-50"
                        >
                          <input
                            type="checkbox"
                            checked={courseForm.skillIds.includes(
                              skill.skillId
                            )}
                            onChange={() => toggleSkill(skill.skillId)}
                            className="h-4 w-4 accent-[#5540F5]"
                          />
                          <span className="text-slate-700">
                            {skill.skillName}
                          </span>
                        </label>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <FieldLabel>Final course MCQ</FieldLabel>
                  <select
                    value={courseForm.finalAssessmentVersionId}
                    onChange={(e) =>
                      setCourseForm((previous) => ({
                        ...previous,
                        finalAssessmentVersionId: e.target.value,
                      }))
                    }
                    className={inputClass}
                  >
                    <option value="">Select a published MCQ before publishing</option>
                    {finalAssessments.map((assessment) => (
                      <option
                        key={assessment.assessmentVersionId}
                        value={assessment.assessmentVersionId}
                      >
                        {assessment.assessmentName}
                      </option>
                    ))}
                  </select>
                  <p className="mt-2 text-xs leading-5 text-slate-500">
                    The six skill levels remain Beginner, Basic, Intermediate,
                    Advanced, Expert, and Master. Course difficulty groups them
                    in pairs.
                  </p>
                </div>

                <div className="flex flex-col-reverse gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:justify-end">
                  <button
                    type="button"
                    onClick={() => setCourseModalOpen(false)}
                    className="rounded-xl border border-slate-200 px-5 py-3 text-sm font-semibold text-slate-600 hover:bg-slate-50"
                  >
                    Cancel
                  </button>

                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#5540F5] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#4530DF] disabled:opacity-60"
                  >
                    {saving && (
                      <RefreshCw size={16} className="animate-spin" />
                    )}
                    {saving
                      ? "Saving..."
                      : editingCourse
                        ? "Save Changes"
                        : "Create Course"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* COURSE DETAILS MODAL */}

        {viewCourse && (
          <div className="fixed inset-0 z-[85] flex items-center justify-center overflow-y-auto bg-[#111D3A]/65 p-3 backdrop-blur-sm sm:p-5">
            <div className="my-auto flex max-h-[95vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-[#F6F7FB] shadow-2xl">
              <div className="flex items-center justify-between bg-[#111D3A] px-5 py-5 text-white sm:px-7">
                <div className="min-w-0">
                  <p className="text-xs font-semibold uppercase tracking-wider text-indigo-200">
                    Course overview
                  </p>
                  <h2 className="mt-1 truncate text-xl font-bold">
                    {viewCourse.courseName}
                  </h2>
                </div>

                <button
                  type="button"
                  onClick={() => setViewCourse(null)}
                  className="rounded-lg p-2 text-white/70 hover:bg-white/10 hover:text-white"
                >
                  <X size={21} />
                </button>
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto p-5 sm:p-7">
                {courseDetailLoading ? (
                  <div className="flex items-center justify-center gap-3 py-16 text-slate-500">
                    <RefreshCw size={20} className="animate-spin" />
                    Loading course details...
                  </div>
                ) : (
                  <>
                    <div className="mb-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <DifficultyBadge difficulty={viewCourse.difficulty} />
                        <StatusBadge published={viewCourse.isPublished} />
                      </div>

                      <h3 className="mt-5 text-2xl font-extrabold text-[#111D3A]">
                        {viewCourse.courseName}
                      </h3>

                      <p className="mt-3 whitespace-pre-wrap text-sm leading-7 text-slate-600">
                        {viewCourse.description ||
                          "No course description available."}
                      </p>

                      <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <div className="rounded-xl bg-[#F5F6FC] p-4">
                          <Clock size={19} className="text-[#5540F5]" />
                          <p className="mt-2 text-xs text-slate-500">
                            Duration
                          </p>
                          <p className="mt-1 font-bold text-[#111D3A]">
                            {viewCourse.durationHours
                              ? `${viewCourse.durationHours} hours`
                              : "Not specified"}
                          </p>
                        </div>

                        <div className="rounded-xl bg-[#F5F6FC] p-4">
                          <Layers size={19} className="text-[#5540F5]" />
                          <p className="mt-2 text-xs text-slate-500">
                            Total lessons
                          </p>
                          <p className="mt-1 font-bold text-[#111D3A]">
                            {viewCourseLessons.length}
                          </p>
                        </div>

                        <div className="rounded-xl bg-[#F5F6FC] p-4">
                          <GraduationCap
                            size={19}
                            className="text-[#5540F5]"
                          />
                          <p className="mt-2 text-xs text-slate-500">
                            Difficulty
                          </p>
                          <p className="mt-1 font-bold text-[#111D3A]">
                            {viewCourse.difficulty}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="mb-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                      <h3 className="flex items-center gap-2 font-bold text-[#111D3A]">
                        <GraduationCap
                          size={19}
                          className="text-[#5540F5]"
                        />
                        Related Skills
                      </h3>

                      <div className="mt-4 flex flex-wrap gap-2">
                        {viewCourse.skills?.length > 0 ? (
                          viewCourse.skills.map((skill) => (
                            <span
                              key={skill.skillId}
                              className="rounded-lg bg-indigo-50 px-3 py-2 text-xs font-semibold text-[#5540F5]"
                            >
                              {skill.skillName}
                            </span>
                          ))
                        ) : (
                          <p className="text-sm text-slate-400">
                            Skill details are not available.
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                      <div className="mb-4 flex items-center justify-between">
                        <h3 className="flex items-center gap-2 font-bold text-[#111D3A]">
                          <ListChecks
                            size={19}
                            className="text-[#5540F5]"
                          />
                          Course Lessons
                        </h3>
                        <span className="text-xs text-slate-400">
                          {viewCourseLessons.length} lesson(s)
                        </span>
                      </div>

                      {viewCourseLessons.length === 0 ? (
                        <p className="rounded-xl bg-slate-50 p-5 text-center text-sm text-slate-500">
                          No lessons have been added to this course.
                        </p>
                      ) : (
                        <div className="space-y-3">
                          {viewCourseLessons.map((lesson) => (
                            <div
                              key={lesson.lessonId}
                              className="flex items-center gap-3 rounded-xl border border-slate-100 p-4"
                            >
                              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-sm font-bold text-[#5540F5]">
                                {lesson.displayOrder}
                              </div>

                              <div className="min-w-0 flex-1">
                                <p className="font-semibold text-[#17233F]">
                                  {lesson.lessonTitle}
                                </p>
                                <p className="mt-1 text-xs text-slate-500">
                                  {lesson.estimatedMinutes
                                    ? `${lesson.estimatedMinutes} minutes`
                                    : "Duration not specified"}
                                </p>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>

              <div className="flex justify-end border-t border-slate-200 bg-white px-5 py-4">
                <button
                  type="button"
                  onClick={() => setViewCourse(null)}
                  className="rounded-xl bg-[#293B60] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#111D3A]"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}

        {/* LESSON MANAGEMENT MODAL */}

        {lessonCourse && (
          <div className="fixed inset-0 z-[80] flex items-center justify-center overflow-y-auto bg-[#111D3A]/65 p-3 backdrop-blur-sm sm:p-5">
            <div className="my-auto flex max-h-[96vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
              <div className="flex items-center justify-between bg-[#111D3A] px-5 py-4 text-white sm:px-7">
                <div className="min-w-0">
                  <p className="text-xs font-semibold uppercase tracking-wider text-indigo-200">
                    Course lessons
                  </p>
                  <h2 className="mt-1 truncate text-lg font-bold sm:text-xl">
                    {lessonCourse.courseName}
                  </h2>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setLessonCourse(null);
                    setLessonFormOpen(false);
                    setEditingLesson(null);
                    setViewLesson(null);
                  }}
                  className="rounded-lg p-2 text-white/70 hover:bg-white/10 hover:text-white"
                >
                  <X size={21} />
                </button>
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto bg-[#F7F8FC] p-5 sm:p-7">
                {viewLesson ? (
                  <div>
                    <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => setViewLesson(null)}
                        className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-[#293B60] shadow-sm hover:bg-slate-50"
                      >
                        <ArrowLeft size={16} />
                        Back to lessons
                      </button>

                      <span className="rounded-lg bg-indigo-50 px-3 py-2 text-xs font-bold text-[#5540F5]">
                        Lesson {viewLesson.displayOrder}
                      </span>
                    </div>

                    <div className="mb-5 rounded-2xl bg-[#111D3A] p-6 text-white shadow-lg sm:p-8">
                      <p className="text-xs font-bold uppercase tracking-wider text-indigo-200">
                        Learning material
                      </p>

                      <h3 className="mt-3 text-2xl font-extrabold leading-tight sm:text-3xl">
                        {viewLesson.lessonTitle}
                      </h3>

                      <div className="mt-5 flex flex-wrap items-center gap-4 text-sm text-slate-300">
                        <span className="inline-flex items-center gap-2">
                          <Clock size={15} />
                          {viewLesson.estimatedMinutes
                            ? `${viewLesson.estimatedMinutes} minutes`
                            : "Duration not specified"}
                        </span>
                        <span className="inline-flex items-center gap-2">
                          <BookOpen size={15} />
                          Lesson {viewLesson.displayOrder}
                        </span>
                      </div>
                    </div>

                    <MarkdownPreview content={viewLesson.lessonContent} />
                  </div>
                ) : !lessonFormOpen ? (
                  <>
                    <div className="mb-6 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                      <div>
                        <h3 className="text-lg font-extrabold text-[#111D3A]">
                          Learning Lessons
                        </h3>
                        <p className="mt-1 text-sm text-slate-500">
                          Manage the learning material inside this course.
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={openAddLesson}
                        className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#5540F5] px-5 py-3 text-sm font-semibold text-white shadow-md shadow-indigo-500/20 hover:bg-[#4530DF]"
                      >
                        <Plus size={17} />
                        Add Lesson
                      </button>
                    </div>

                    {lessonLoading ? (
                      <div className="py-14 text-center text-slate-500">
                        <RefreshCw className="mx-auto mb-2 animate-spin" />
                        Loading lessons...
                      </div>
                    ) : lessons.length === 0 ? (
                      <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-14 text-center">
                        <BookMarked
                          className="mx-auto text-slate-300"
                          size={40}
                        />
                        <h3 className="mt-3 font-bold text-[#111D3A]">
                          No lessons added yet
                        </h3>
                        <p className="mt-1 text-sm text-slate-500">
                          Start adding original learning material to this
                          course.
                        </p>

                        <button
                          type="button"
                          onClick={openAddLesson}
                          className="mt-4 rounded-xl bg-[#5540F5] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#4530DF]"
                        >
                          Create First Lesson
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {sortedLessons.map((lesson, index) => (
                          <div
                            key={lesson.lessonId}
                            className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:shadow-md sm:flex-row sm:items-center"
                          >
                            <div className="flex min-w-0 items-start gap-3">
                              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-sm font-extrabold text-[#5540F5]">
                                {lesson.displayOrder}
                              </div>

                              <div className="min-w-0">
                                <h4 className="font-bold text-[#111D3A]">
                                  {lesson.lessonTitle}
                                </h4>

                                <p className="mt-1 line-clamp-2 text-sm leading-6 text-slate-500">
                                  {lesson.lessonContent
                                    .replace(/[#>*_`[\]()]/g, " ")
                                    .slice(0, 160)}
                                </p>

                                <p className="mt-2 flex items-center gap-1.5 text-xs text-slate-400">
                                  <Clock size={13} />
                                  {lesson.estimatedMinutes
                                    ? `${lesson.estimatedMinutes} minutes`
                                    : "Duration not specified"}
                                </p>
                              </div>
                            </div>

                            <div className="flex shrink-0 flex-wrap items-center gap-1">
                              <ActionButton
                                title="View complete lesson"
                                color="green"
                                onClick={() => setViewLesson(lesson)}
                              >
                                <Eye size={17} />
                              </ActionButton>

                              <ActionButton
                                title="Move up"
                                disabled={index === 0 || reordering}
                                onClick={() => moveLesson(lesson, -1)}
                              >
                                <ChevronUp size={17} />
                              </ActionButton>

                              <ActionButton
                                title="Move down"
                                disabled={
                                  index === sortedLessons.length - 1 ||
                                  reordering
                                }
                                onClick={() => moveLesson(lesson, 1)}
                              >
                                <ChevronDown size={17} />
                              </ActionButton>

                              <ActionButton
                                title="Edit lesson"
                                color="indigo"
                                onClick={() => openEditLesson(lesson)}
                              >
                                <Pencil size={17} />
                              </ActionButton>

                              <ActionButton
                                title="Delete lesson"
                                color="red"
                                disabled={busyLessonId === lesson.lessonId}
                                onClick={() => askDeleteLesson(lesson)}
                              >
                                <Trash2 size={17} />
                              </ActionButton>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                ) : (
                  <form onSubmit={saveLesson} className="space-y-5">
                    <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                      <div>
                        <h3 className="text-lg font-extrabold text-[#111D3A]">
                          {editingLesson ? "Edit Lesson" : "Create Lesson"}
                        </h3>
                        <p className="mt-1 text-sm text-slate-500">
                          Write structured learning material for learners.
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => setLessonFormOpen(false)}
                        className="self-start rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-[#293B60] hover:bg-slate-50"
                      >
                        Back to lessons
                      </button>
                    </div>

                    <div className="grid grid-cols-1 gap-4 rounded-2xl border border-slate-200 bg-white p-5 sm:grid-cols-2 xl:grid-cols-[minmax(0,1.3fr)_120px_150px_1fr_1fr]">
                      <div>
                        <FieldLabel>Lesson Title *</FieldLabel>
                        <input
                          required
                          maxLength={200}
                          value={lessonForm.lessonTitle}
                          onChange={(e) =>
                            setLessonForm((previous) => ({
                              ...previous,
                              lessonTitle: e.target.value,
                            }))
                          }
                          placeholder="e.g. Introduction to Python"
                          className={inputClass}
                        />
                      </div>

                      <div>
                        <FieldLabel>Lesson Order *</FieldLabel>
                        <input
                          required
                          type="number"
                          min="1"
                          max="1000"
                          value={lessonForm.displayOrder}
                          onChange={(e) =>
                            setLessonForm((previous) => ({
                              ...previous,
                              displayOrder: e.target.value,
                            }))
                          }
                          className={inputClass}
                        />
                      </div>

                      <div>
                        <FieldLabel>Time (minutes)</FieldLabel>
                        <input
                          type="number"
                          min="1"
                          max="10000"
                          value={lessonForm.estimatedMinutes}
                          onChange={(e) =>
                            setLessonForm((previous) => ({
                              ...previous,
                              estimatedMinutes: e.target.value,
                            }))
                          }
                          placeholder="e.g. 30"
                          className={inputClass}
                        />
                      </div>

                      <div>
                        <FieldLabel>Lesson skill *</FieldLabel>
                        <select
                          required
                          value={lessonForm.skillId}
                          onChange={(e) =>
                            setLessonForm((previous) => ({
                              ...previous,
                              skillId: e.target.value,
                            }))
                          }
                          className={inputClass}
                        >
                          <option value="">Select a skill</option>
                          {skills
                            .filter(
                              (skill) =>
                                !lessonCourse?.skillIds?.length ||
                                lessonCourse.skillIds.includes(skill.skillId)
                            )
                            .map((skill) => (
                              <option key={skill.skillId} value={skill.skillId}>
                                {skill.skillName}
                              </option>
                            ))}
                        </select>
                      </div>

                      <div>
                        <FieldLabel>Skill stage *</FieldLabel>
                        <select
                          required
                          value={lessonForm.skillLevelId}
                          onChange={(e) =>
                            setLessonForm((previous) => ({
                              ...previous,
                              skillLevelId: e.target.value,
                            }))
                          }
                          className={inputClass}
                        >
                          <option value="">Select a stage</option>
                          {lessonLevelOptions.map((level) => (
                            <option
                              key={level.skillLevelId}
                              value={level.skillLevelId}
                            >
                              {level.levelName}
                            </option>
                          ))}
                        </select>
                        <p className="mt-1 text-[11px] text-slate-500">
                          {lessonCourse?.difficulty} courses cover{" "}
                          {lessonLevelOptions.map((level) => level.levelName).join(" + ")}.
                        </p>
                      </div>
                    </div>

                    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
                      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4">
                        <div>
                          <h4 className="font-bold text-[#111D3A]">
                            Lesson Content *
                          </h4>
                          <p className="mt-1 text-xs text-slate-500">
                            Use Markdown to format your lesson.
                          </p>
                        </div>

                        <div className="flex rounded-xl bg-slate-100 p-1">
                          <button
                            type="button"
                            onClick={() => setLessonTab("write")}
                            className={`rounded-lg px-4 py-2 text-xs font-bold transition ${
                              lessonTab === "write"
                                ? "bg-white text-[#5540F5] shadow-sm"
                                : "text-slate-500 hover:text-[#293B60]"
                            }`}
                          >
                            Write Content
                          </button>

                          <button
                            type="button"
                            onClick={() => setLessonTab("preview")}
                            className={`rounded-lg px-4 py-2 text-xs font-bold transition ${
                              lessonTab === "preview"
                                ? "bg-white text-[#5540F5] shadow-sm"
                                : "text-slate-500 hover:text-[#293B60]"
                            }`}
                          >
                            Preview
                          </button>
                        </div>
                      </div>

                      <div className="p-4">
                        {lessonTab === "write" ? (
                          <>
                            <textarea
                              required
                              rows={18}
                              value={lessonForm.lessonContent}
                              onChange={(e) =>
                                setLessonForm((previous) => ({
                                  ...previous,
                                  lessonContent: e.target.value,
                                }))
                              }
                              placeholder={`# Introduction to Python

Python is a popular programming language used for data analysis.

## Variables

A variable stores a value.

## Example

\`\`\`python
student_name = "Alex"
marks = 85
print(student_name, marks)
\`\`\`

## Practical Exercise

1. Create a variable named age.
2. Store your age in it.
3. Print the value.
`}
                              className={`${inputClass} min-h-[360px] resize-y font-mono text-[13px] leading-7`}
                            />

                            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                              <span>
                                Supports headings, lists, tables, links and
                                code blocks.
                              </span>
                              <span>
                                {lessonForm.lessonContent.length.toLocaleString()}{" "}
                                characters
                              </span>
                            </div>
                          </>
                        ) : (
                          <MarkdownPreview
                            content={lessonForm.lessonContent}
                          />
                        )}
                      </div>
                    </div>

                    <div className="flex flex-col-reverse gap-3 border-t border-slate-200 pt-5 sm:flex-row sm:justify-end">
                      <button
                        type="button"
                        onClick={() => setLessonFormOpen(false)}
                        className="rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-semibold text-slate-600 hover:bg-slate-50"
                      >
                        Cancel
                      </button>

                      <button
                        type="submit"
                        disabled={lessonSaving}
                        className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#5540F5] px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-[#4530DF] disabled:opacity-60"
                      >
                        {lessonSaving ? (
                          <RefreshCw size={16} className="animate-spin" />
                        ) : (
                          <Save size={16} />
                        )}

                        {lessonSaving
                          ? "Saving..."
                          : editingLesson
                            ? "Save Lesson"
                            : "Add Lesson"}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </div>
          </div>
        )}

        {/* CONFIRMATION MODAL */}

        {confirmAction && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-[#111D3A]/65 p-4 backdrop-blur-sm">
            <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
              <div className="flex items-center gap-3">
                <div
                  className={`rounded-xl p-3 ${
                    confirmAction.type === "publish"
                      ? "bg-indigo-50 text-[#5540F5]"
                      : confirmAction.type === "unpublish"
                        ? "bg-amber-50 text-amber-600"
                        : "bg-red-50 text-red-600"
                  }`}
                >
                  <confirmAction.icon size={22} />
                </div>

                <div>
                  <h3 className="font-bold text-[#111D3A]">
                    {confirmAction.title}
                  </h3>
                  <p className="mt-1 text-xs text-slate-500">
                    Please confirm this action.
                  </p>
                </div>
              </div>

              <p className="mt-5 text-sm leading-6 text-slate-600">
                {confirmAction.message}
              </p>

              <div className="mt-6 flex justify-end gap-3">
                <button
                  type="button"
                  disabled={actionSaving}
                  onClick={() => setConfirmAction(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                >
                  Cancel
                </button>

                <button
                  type="button"
                  disabled={actionSaving}
                  onClick={executeConfirmedAction}
                  className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60 ${confirmAction.confirmColor}`}
                >
                  {actionSaving && (
                    <RefreshCw size={15} className="animate-spin" />
                  )}
                  {actionSaving ? "Please wait..." : confirmAction.confirmText}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}