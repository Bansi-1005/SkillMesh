using System.Security.Claims;
using Dapper;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SkillMesh.API.Data;

namespace SkillMesh.API.Controllers;

[ApiController]
[Authorize(Roles = "Learner")]
[Route("api/LearnerLearningPath")]
public sealed class LearnerLearningPathController : ControllerBase
{
    private readonly DbConnectionFactory _connectionFactory;

    public LearnerLearningPathController(DbConnectionFactory connectionFactory)
    {
        _connectionFactory = connectionFactory;
    }

    [HttpGet]
    public async Task<IActionResult> GetRecommendedCourses()
    {
        var learnerId = GetLearnerId();
        if (learnerId is null) return Unauthorized();

        using var connection = _connectionFactory.CreateConnection();
        var courses = await connection.QueryAsync<CourseOverview>(
            """
            SELECT DISTINCT
                C.CourseId,
                C.CourseName,
                C.Description,
                C.Difficulty,
                C.DurationHours,
                CAST(CASE WHEN LP.Status = 'Completed' THEN 100
                    WHEN LessonCounts.TotalLessons = 0 THEN 0
                    ELSE ROUND(100.0 * LessonCounts.DoneLessons
                               / LessonCounts.TotalLessons, 0)
                    END AS int) AS ProgressPercentage,
                LessonCounts.TotalLessons,
                LessonCounts.DoneLessons AS CompletedLessons,
                CAST(CASE WHEN LP.Status = 'Completed' THEN 1 ELSE 0 END AS bit)
                    AS IsCompleted
            FROM dbo.Courses C
            INNER JOIN dbo.CourseSkills CS ON CS.CourseId = C.CourseId
            INNER JOIN dbo.LearnerCareerGoals CG ON CG.LearnerId = @LearnerId
            INNER JOIN dbo.JobRoleSkills JRS
                ON JRS.JobRoleId = CG.JobRoleId
               AND JRS.SkillId = CS.SkillId
            INNER JOIN dbo.SkillLevels RequiredLevel
                ON RequiredLevel.SkillLevelId = JRS.RequiredSkillLevelId
            LEFT JOIN dbo.LearnerSkills LS
                ON LS.LearnerId = @LearnerId
               AND LS.SkillId = CS.SkillId
               AND LS.IsSkillVerified = 1
            LEFT JOIN dbo.SkillLevels CurrentLevel
                ON CurrentLevel.SkillLevelId = LS.CurrentSkillLevelId
            LEFT JOIN dbo.LearningProgress LP
                ON LP.LearnerId = @LearnerId
               AND LP.CourseId = C.CourseId
            CROSS APPLY
            (
                SELECT
                    COUNT(*) AS TotalLessons,
                    SUM(CASE WHEN
                        EXISTS
                        (
                            SELECT 1
                            FROM dbo.CourseLessonCompletions LCC
                            WHERE LCC.LearnerId = @LearnerId
                              AND LCC.LessonId = CL.LessonId
                        )
                        OR
                        (
                            CL.SkillId IS NOT NULL
                            AND CL.SkillLevelId IS NOT NULL
                            AND EXISTS
                            (
                                SELECT 1
                                FROM dbo.LearnerSkills VerifiedSkill
                                INNER JOIN dbo.SkillLevels VerifiedLevel
                                    ON VerifiedLevel.SkillLevelId =
                                       VerifiedSkill.CurrentSkillLevelId
                                INNER JOIN dbo.SkillLevels LessonLevel
                                    ON LessonLevel.SkillLevelId = CL.SkillLevelId
                                WHERE VerifiedSkill.LearnerId = @LearnerId
                                  AND VerifiedSkill.SkillId = CL.SkillId
                                  AND VerifiedSkill.IsSkillVerified = 1
                                  AND VerifiedLevel.LevelNumber >=
                                      LessonLevel.LevelNumber
                            )
                        )
                        THEN 1 ELSE 0 END) AS DoneLessons
                FROM dbo.CourseLessons CL
                WHERE CL.CourseId = C.CourseId
                  AND CL.SkillId IS NOT NULL
                  AND CL.SkillLevelId IS NOT NULL
            ) LessonCounts
            WHERE C.IsPublished = 1
              AND
              (
                  COALESCE(CurrentLevel.LevelNumber, -1) < RequiredLevel.LevelNumber
                  OR LP.Status IN ('InProgress', 'Completed')
              )
              AND EXISTS
              (
                  SELECT 1
                  FROM dbo.CourseLessons ConfiguredLesson
                  WHERE ConfiguredLesson.CourseId = C.CourseId
                    AND ConfiguredLesson.SkillId = CS.SkillId
                    AND ConfiguredLesson.SkillLevelId IS NOT NULL
              )
              AND NOT EXISTS
              (
                  SELECT 1
                  FROM dbo.CourseLessons UnconfiguredLesson
                  WHERE UnconfiguredLesson.CourseId = C.CourseId
                    AND (UnconfiguredLesson.SkillId IS NULL
                         OR UnconfiguredLesson.SkillLevelId IS NULL)
              )
            ORDER BY C.CourseName;
            """,
            new { LearnerId = learnerId.Value });

        var courseList = courses.ToList();
        if (courseList.Count == 0) return Ok(courseList);

        var skills = await connection.QueryAsync<CourseSkillOverview>(
            """
            SELECT DISTINCT
                CS.CourseId,
                S.SkillId,
                S.SkillName,
                COALESCE(CurrentLevel.LevelName, 'Not verified') AS CurrentLevel,
                RequiredLevel.LevelName AS RequiredLevel
            FROM dbo.CourseSkills CS
            INNER JOIN dbo.Courses C ON C.CourseId = CS.CourseId
            INNER JOIN dbo.LearnerCareerGoals CG ON CG.LearnerId = @LearnerId
            INNER JOIN dbo.JobRoleSkills JRS
                ON JRS.JobRoleId = CG.JobRoleId AND JRS.SkillId = CS.SkillId
            INNER JOIN dbo.SkillLevels RequiredLevel
                ON RequiredLevel.SkillLevelId = JRS.RequiredSkillLevelId
            INNER JOIN dbo.Skills S ON S.SkillId = CS.SkillId
            LEFT JOIN dbo.LearnerSkills LS
                ON LS.LearnerId = @LearnerId
               AND LS.SkillId = CS.SkillId
               AND LS.IsSkillVerified = 1
            LEFT JOIN dbo.SkillLevels CurrentLevel
                ON CurrentLevel.SkillLevelId = LS.CurrentSkillLevelId
            WHERE CS.CourseId IN @CourseIds
              AND
              (
                  COALESCE(CurrentLevel.LevelNumber, -1) < RequiredLevel.LevelNumber
                  OR EXISTS
                  (
                      SELECT 1 FROM dbo.LearningProgress LP
                      WHERE LP.LearnerId = @LearnerId
                        AND LP.CourseId = CS.CourseId
                        AND LP.Status IN ('InProgress', 'Completed')
                  )
              )
            ORDER BY CS.CourseId, S.SkillName;
            """,
            new
            {
                LearnerId = learnerId.Value,
                CourseIds = courseList.Select(course => course.CourseId).ToArray()
            });

        var skillsByCourse = skills
            .GroupBy(skill => skill.CourseId)
            .ToDictionary(group => group.Key, group => group.ToList());

        foreach (var course in courseList)
        {
            course.Skills = skillsByCourse.GetValueOrDefault(course.CourseId, []);
        }

        return Ok(courseList);
    }

    [HttpGet("course/{courseId:int}")]
    public async Task<IActionResult> GetCourse(int courseId)
    {
        var learnerId = GetLearnerId();
        if (learnerId is null) return Unauthorized();

        using var connection = _connectionFactory.CreateConnection();
        if (!await IsRecommendedCourse(connection, learnerId.Value, courseId))
            return NotFound("This course is not part of your current learning path.");

        var course = await connection.QuerySingleOrDefaultAsync<CourseDetails>(
            """
            SELECT CourseId, CourseName, Description, Difficulty, DurationHours,
                   FinalAssessmentVersionId,
                   AV.AssessmentId AS FinalAssessmentId,
                   AV.AssessmentName AS FinalAssessmentName
            FROM dbo.Courses
            LEFT JOIN dbo.AssessmentVersions AV
                ON AV.AssessmentVersionId = Courses.FinalAssessmentVersionId
            WHERE CourseId = @CourseId AND IsPublished = 1;
            """,
            new { CourseId = courseId });

        if (course is null) return NotFound("Course not found.");

        var lessons = (await connection.QueryAsync<LessonDetails>(
            """
            SELECT
                CL.LessonId,
                CL.CourseId,
                CL.LessonTitle,
                CL.LessonContent,
                CL.DisplayOrder,
                CL.EstimatedMinutes,
                CL.SkillId,
                S.SkillName,
                CL.SkillLevelId,
                SL.LevelName AS SkillLevelName,
                SL.LevelNumber,
                CAST(CASE WHEN Completion.LessonId IS NOT NULL
                          OR VerifiedLevel.LevelNumber >= SL.LevelNumber
                          THEN 1 ELSE 0 END AS bit) AS IsCompleted,
                CAST(CASE WHEN Completion.LessonId IS NULL
                               AND VerifiedLevel.LevelNumber >= SL.LevelNumber
                          THEN 1 ELSE 0 END AS bit) AS IsSkippedByVerifiedSkill
            FROM dbo.CourseLessons CL
            INNER JOIN dbo.Skills S ON S.SkillId = CL.SkillId
            INNER JOIN dbo.SkillLevels SL ON SL.SkillLevelId = CL.SkillLevelId
            LEFT JOIN dbo.CourseLessonCompletions Completion
                ON Completion.LessonId = CL.LessonId
               AND Completion.LearnerId = @LearnerId
            OUTER APPLY
            (
                SELECT MAX(CurrentLevel.LevelNumber) AS LevelNumber
                FROM dbo.LearnerSkills LS
                INNER JOIN dbo.SkillLevels CurrentLevel
                    ON CurrentLevel.SkillLevelId = LS.CurrentSkillLevelId
                WHERE LS.LearnerId = @LearnerId
                  AND LS.SkillId = CL.SkillId
                  AND LS.IsSkillVerified = 1
            ) VerifiedLevel
            WHERE CL.CourseId = @CourseId
            ORDER BY CL.DisplayOrder, CL.LessonId;
            """,
            new { LearnerId = learnerId.Value, CourseId = courseId })).ToList();

        var stageRows = await connection.QueryAsync<StageAssessment>(
            """
            SELECT DISTINCT
                CL.SkillId,
                S.SkillName,
                CL.SkillLevelId,
                SL.LevelName AS SkillLevelName,
                SL.LevelNumber,
                A.AssessmentId,
                AV.AssessmentVersionId,
                AV.AssessmentName,
                CAST(CASE WHEN VerifiedLevel.LevelNumber >= SL.LevelNumber
                          THEN 1 ELSE 0 END AS bit) AS IsSkillLevelVerified,
                CAST(CASE WHEN AV.AssessmentVersionId IS NULL THEN 0 ELSE 1 END AS bit)
                    AS HasPublishedAssessment
            FROM dbo.CourseLessons CL
            INNER JOIN dbo.Skills S ON S.SkillId = CL.SkillId
            INNER JOIN dbo.SkillLevels SL ON SL.SkillLevelId = CL.SkillLevelId
            LEFT JOIN dbo.Assessments A
                ON A.SkillId = CL.SkillId
               AND A.AssessmentType = 'Skill'
               AND A.IsActive = 1
            LEFT JOIN dbo.AssessmentVersions AV
                ON AV.AssessmentId = A.AssessmentId
               AND AV.SkillLevelId = CL.SkillLevelId
               AND AV.VersionStatus = 'Published'
            OUTER APPLY
            (
                SELECT MAX(CurrentLevel.LevelNumber) AS LevelNumber
                FROM dbo.LearnerSkills LS
                INNER JOIN dbo.SkillLevels CurrentLevel
                    ON CurrentLevel.SkillLevelId = LS.CurrentSkillLevelId
                WHERE LS.LearnerId = @LearnerId
                  AND LS.SkillId = CL.SkillId
                  AND LS.IsSkillVerified = 1
            ) VerifiedLevel
            WHERE CL.CourseId = @CourseId
            ORDER BY SL.LevelNumber, S.SkillName;
            """,
            new { CourseId = courseId });

        var stages = new List<StageAssessment>();
        foreach (var stage in stageRows)
        {
            stage.LessonsComplete = lessons
                .Where(lesson => lesson.SkillId == stage.SkillId
                              && lesson.SkillLevelId == stage.SkillLevelId)
                .All(lesson => lesson.IsCompleted);

            stage.IsAssessmentPassed = stage.AssessmentVersionId is not null &&
                await connection.ExecuteScalarAsync<bool>(
                    """
                    SELECT CASE WHEN EXISTS
                    (
                        SELECT 1 FROM dbo.AssessmentAttempts
                        WHERE LearnerId = @LearnerId
                          AND AssessmentVersionId = @AssessmentVersionId
                          AND IsPassed = 1
                    ) THEN 1 ELSE 0 END;
                    """,
                    new
                    {
                        LearnerId = learnerId.Value,
                        stage.AssessmentVersionId
                    });

            stage.IsAssessmentUnlocked = stage.AssessmentVersionId is not null &&
                await IsStageAssessmentUnlocked(
                    connection,
                    learnerId.Value,
                    courseId,
                    stage.SkillId,
                    stage.SkillLevelId);

            stages.Add(stage);
        }

        var completedLessons = lessons.Count(lesson => lesson.IsCompleted);
        var progress = lessons.Count == 0
            ? 0
            : (int)Math.Round(100d * completedLessons / lessons.Count);

        var finalAssessmentUnlocked = course.FinalAssessmentVersionId is not null
            && await IsFinalAssessmentUnlocked(connection, learnerId.Value, courseId);

        var finalPassed = course.FinalAssessmentVersionId is not null
            && await connection.ExecuteScalarAsync<bool>(
                """
                SELECT CASE WHEN EXISTS
                (
                    SELECT 1 FROM dbo.AssessmentAttempts
                    WHERE LearnerId = @LearnerId
                      AND AssessmentVersionId = @VersionId
                      AND IsPassed = 1
                ) THEN 1 ELSE 0 END;
                """,
                new
                {
                    LearnerId = learnerId.Value,
                    VersionId = course.FinalAssessmentVersionId
                });

        return Ok(new
        {
            course.CourseId,
            course.CourseName,
            course.Description,
            course.Difficulty,
            course.DurationHours,
            progressPercentage = finalPassed ? 100 : progress,
            completedLessons,
            totalLessons = lessons.Count,
            lessons,
            stages,
            course.FinalAssessmentVersionId,
            course.FinalAssessmentId,
            course.FinalAssessmentName,
            isFinalAssessmentUnlocked = finalAssessmentUnlocked,
            isCompleted = finalPassed
        });
    }

    [HttpPost("lesson/{lessonId:int}/complete")]
    public async Task<IActionResult> CompleteLesson(int lessonId)
    {
        var learnerId = GetLearnerId();
        if (learnerId is null) return Unauthorized();

        using var connection = _connectionFactory.CreateConnection();
        connection.Open();
        using var transaction = connection.BeginTransaction();

        var lesson = await connection.QuerySingleOrDefaultAsync<LessonDetails>(
            """
            SELECT CL.LessonId, CL.CourseId, CL.SkillId, CL.SkillLevelId,
                   CL.DisplayOrder, SL.LevelNumber
            FROM dbo.CourseLessons CL
            INNER JOIN dbo.SkillLevels SL ON SL.SkillLevelId = CL.SkillLevelId
            WHERE CL.LessonId = @LessonId;
            """,
            new { LessonId = lessonId },
            transaction);

        if (lesson is null)
        {
            transaction.Rollback();
            return NotFound("Lesson not found or its stage has not been configured.");
        }

        if (!await IsRecommendedCourse(connection, learnerId.Value, lesson.CourseId, transaction))
        {
            transaction.Rollback();
            return NotFound("This lesson is not part of your current learning path.");
        }

        var verifiedLevel = await GetVerifiedLevelNumber(
            connection,
            transaction,
            learnerId.Value,
            lesson.SkillId,
            lesson.SkillLevelId);

        if (verifiedLevel >= lesson.LevelNumber)
        {
            transaction.Rollback();
            return Conflict("Your verified skill level already covers this lesson.");
        }

        var unfinishedEarlierLesson = await connection.ExecuteScalarAsync<bool>(
            """
            SELECT CASE WHEN EXISTS
            (
                SELECT 1
                FROM dbo.CourseLessons Earlier
                INNER JOIN dbo.SkillLevels EarlierLevel
                    ON EarlierLevel.SkillLevelId = Earlier.SkillLevelId
                OUTER APPLY
                (
                    SELECT MAX(CurrentLevel.LevelNumber) AS LevelNumber
                    FROM dbo.LearnerSkills LS
                    INNER JOIN dbo.SkillLevels CurrentLevel
                        ON CurrentLevel.SkillLevelId = LS.CurrentSkillLevelId
                    WHERE LS.LearnerId = @LearnerId
                      AND LS.SkillId = Earlier.SkillId
                      AND LS.IsSkillVerified = 1
                ) VerifiedLevel
                WHERE Earlier.CourseId = @CourseId
                  AND Earlier.DisplayOrder < @DisplayOrder
                  AND NOT EXISTS
                  (
                      SELECT 1 FROM dbo.CourseLessonCompletions C
                      WHERE C.LearnerId = @LearnerId
                        AND C.LessonId = Earlier.LessonId
                  )
                  AND COALESCE(VerifiedLevel.LevelNumber, -1) <
                      EarlierLevel.LevelNumber
            ) THEN 1 ELSE 0 END;
            """,
            new
            {
                LearnerId = learnerId.Value,
                lesson.CourseId,
                lesson.DisplayOrder
            },
            transaction);

        if (unfinishedEarlierLesson)
        {
            transaction.Rollback();
            return Conflict("Complete the earlier lessons in this course first.");
        }

        if (!await IsStageAssessmentUnlocked(
                connection,
                learnerId.Value,
                lesson.CourseId,
                lesson.SkillId,
                lesson.SkillLevelId,
                transaction,
                allowCurrentStageIncomplete: true,
                allowMissingStageAssessment: true))
        {
            transaction.Rollback();
            return Conflict("Complete the earlier lessons and skill-level assessment before continuing.");
        }

        await connection.ExecuteAsync(
            """
            IF NOT EXISTS
            (
                SELECT 1 FROM dbo.CourseLessonCompletions
                WHERE LearnerId = @LearnerId AND LessonId = @LessonId
            )
                INSERT INTO dbo.CourseLessonCompletions (LearnerId, LessonId)
                VALUES (@LearnerId, @LessonId);
            """,
            new { LearnerId = learnerId.Value, LessonId = lessonId },
            transaction);

        await UpdateCourseProgress(
            connection,
            transaction,
            learnerId.Value,
            lesson.CourseId);

        transaction.Commit();
        return Ok(new { message = "Lesson completed.", lessonId });
    }

    private static async Task<bool> IsRecommendedCourse(
        System.Data.IDbConnection connection,
        int learnerId,
        int courseId,
        System.Data.IDbTransaction? transaction = null) =>
        await connection.ExecuteScalarAsync<bool>(
            """
            SELECT CASE WHEN EXISTS
            (
                SELECT 1
                FROM dbo.Courses C
                INNER JOIN dbo.CourseSkills CS ON CS.CourseId = C.CourseId
                INNER JOIN dbo.LearnerCareerGoals CG ON CG.LearnerId = @LearnerId
                INNER JOIN dbo.JobRoleSkills JRS
                    ON JRS.JobRoleId = CG.JobRoleId AND JRS.SkillId = CS.SkillId
                INNER JOIN dbo.SkillLevels RequiredLevel
                    ON RequiredLevel.SkillLevelId = JRS.RequiredSkillLevelId
                LEFT JOIN dbo.LearnerSkills LS
                    ON LS.LearnerId = @LearnerId
                   AND LS.SkillId = CS.SkillId
                   AND LS.IsSkillVerified = 1
                LEFT JOIN dbo.SkillLevels CurrentLevel
                    ON CurrentLevel.SkillLevelId = LS.CurrentSkillLevelId
                WHERE C.CourseId = @CourseId
                  AND C.IsPublished = 1
                  AND EXISTS
                  (
                      SELECT 1 FROM dbo.CourseLessons ConfiguredLesson
                      WHERE ConfiguredLesson.CourseId = C.CourseId
                        AND ConfiguredLesson.SkillId IS NOT NULL
                        AND ConfiguredLesson.SkillLevelId IS NOT NULL
                  )
                  AND NOT EXISTS
                  (
                      SELECT 1 FROM dbo.CourseLessons UnconfiguredLesson
                      WHERE UnconfiguredLesson.CourseId = C.CourseId
                        AND (UnconfiguredLesson.SkillId IS NULL
                             OR UnconfiguredLesson.SkillLevelId IS NULL)
                  )
                  AND
                  (
                      COALESCE(CurrentLevel.LevelNumber, -1) <
                          RequiredLevel.LevelNumber
                      OR EXISTS
                      (
                          SELECT 1 FROM dbo.LearningProgress LP
                          WHERE LP.LearnerId = @LearnerId
                            AND LP.CourseId = C.CourseId
                            AND LP.Status IN ('InProgress', 'Completed')
                      )
                  )
            ) THEN 1 ELSE 0 END;
            """,
            new { LearnerId = learnerId, CourseId = courseId },
            transaction);

    private static async Task<int> GetVerifiedLevelNumber(
        System.Data.IDbConnection connection,
        System.Data.IDbTransaction transaction,
        int learnerId,
        int skillId,
        int skillLevelId) =>
        await connection.ExecuteScalarAsync<int?>(
            """
            SELECT MAX(SL.LevelNumber)
            FROM dbo.LearnerSkills LS
            INNER JOIN dbo.SkillLevels SL ON SL.SkillLevelId = LS.CurrentSkillLevelId
            WHERE LS.LearnerId = @LearnerId
              AND LS.SkillId = @SkillId
              AND LS.IsSkillVerified = 1;
            """,
            new { LearnerId = learnerId, SkillId = skillId },
            transaction) ?? -1;

    private static async Task<bool> IsStageAssessmentUnlocked(
        System.Data.IDbConnection connection,
        int learnerId,
        int courseId,
        int skillId,
        int skillLevelId,
        System.Data.IDbTransaction? transaction = null,
        bool allowCurrentStageIncomplete = false,
        bool allowMissingStageAssessment = false)
    {
        var stage = await connection.QuerySingleOrDefaultAsync<StageAssessment>(
            """
            SELECT TOP (1) CL.SkillId, CL.SkillLevelId, SL.LevelNumber,
                   A.AssessmentId, AV.AssessmentVersionId
            FROM dbo.CourseLessons CL
            INNER JOIN dbo.SkillLevels SL ON SL.SkillLevelId = CL.SkillLevelId
            LEFT JOIN dbo.Assessments A
                ON A.SkillId = CL.SkillId
               AND A.AssessmentType = 'Skill' AND A.IsActive = 1
            LEFT JOIN dbo.AssessmentVersions AV
                ON AV.AssessmentId = A.AssessmentId
               AND AV.SkillLevelId = CL.SkillLevelId
               AND AV.VersionStatus = 'Published'
            WHERE CL.CourseId = @CourseId
              AND CL.SkillId = @SkillId
              AND CL.SkillLevelId = @SkillLevelId;
            """,
            new { CourseId = courseId, SkillId = skillId, SkillLevelId = skillLevelId },
            transaction);

        if (stage is null) return false;
        if (stage.AssessmentVersionId is null && !allowMissingStageAssessment)
            return false;

        var verifiedNumber = await connection.ExecuteScalarAsync<int?>(
            """
            SELECT MAX(SL.LevelNumber)
            FROM dbo.LearnerSkills LS
            INNER JOIN dbo.SkillLevels SL ON SL.SkillLevelId = LS.CurrentSkillLevelId
            WHERE LS.LearnerId = @LearnerId
              AND LS.SkillId = @SkillId
              AND LS.IsSkillVerified = 1;
            """,
            new { LearnerId = learnerId, SkillId = skillId },
            transaction) ?? -1;

        if (verifiedNumber >= stage.LevelNumber) return true;

        if (!allowCurrentStageIncomplete)
        {
            var incompleteLessons = await connection.ExecuteScalarAsync<int>(
                """
                SELECT COUNT(*)
                FROM dbo.CourseLessons CL
                WHERE CL.CourseId = @CourseId
                  AND CL.SkillId = @SkillId
                  AND CL.SkillLevelId = @SkillLevelId
                  AND NOT EXISTS
                  (
                      SELECT 1 FROM dbo.CourseLessonCompletions C
                      WHERE C.LearnerId = @LearnerId
                        AND C.LessonId = CL.LessonId
                  );
                """,
                new { LearnerId = learnerId, CourseId = courseId, SkillId = skillId, SkillLevelId = skillLevelId },
                transaction);

            if (incompleteLessons > 0) return false;
        }

        var unmetEarlierStage = await connection.ExecuteScalarAsync<bool>(
            """
            SELECT CASE WHEN EXISTS
            (
                SELECT 1
                FROM
                (
                    SELECT DISTINCT CL.SkillLevelId, SL.LevelNumber
                    FROM dbo.CourseLessons CL
                    INNER JOIN dbo.SkillLevels SL ON SL.SkillLevelId = CL.SkillLevelId
                    WHERE CL.CourseId = @CourseId
                      AND CL.SkillId = @SkillId
                      AND SL.LevelNumber < @CurrentLevelNumber
                ) Earlier
                WHERE
                    @VerifiedNumber < Earlier.LevelNumber
                    AND
                    (
                        EXISTS
                        (
                            SELECT 1
                            FROM dbo.CourseLessons PreviousLesson
                            WHERE PreviousLesson.CourseId = @CourseId
                              AND PreviousLesson.SkillId = @SkillId
                              AND PreviousLesson.SkillLevelId = Earlier.SkillLevelId
                              AND NOT EXISTS
                              (
                                  SELECT 1 FROM dbo.CourseLessonCompletions C
                                  WHERE C.LearnerId = @LearnerId
                                    AND C.LessonId = PreviousLesson.LessonId
                              )
                        )
                        OR NOT EXISTS
                        (
                            SELECT 1
                            FROM dbo.Assessments A
                            INNER JOIN dbo.AssessmentVersions AV
                                ON AV.AssessmentId = A.AssessmentId
                            INNER JOIN dbo.AssessmentAttempts AA
                                ON AA.AssessmentVersionId = AV.AssessmentVersionId
                            WHERE A.SkillId = @SkillId
                              AND A.AssessmentType = 'Skill'
                              AND AV.SkillLevelId = Earlier.SkillLevelId
                              AND AV.VersionStatus = 'Published'
                              AND AA.LearnerId = @LearnerId
                              AND AA.IsPassed = 1
                        )
                    )
            ) THEN 1 ELSE 0 END;
            """,
            new
            {
                LearnerId = learnerId,
                CourseId = courseId,
                SkillId = skillId,
                CurrentLevelNumber = stage.LevelNumber,
                VerifiedNumber = verifiedNumber
            },
            transaction);

        return !unmetEarlierStage;
    }

    private static async Task<bool> IsFinalAssessmentUnlocked(
        System.Data.IDbConnection connection,
        int learnerId,
        int courseId,
        System.Data.IDbTransaction? transaction = null)
    {
        var missingLessons = await connection.ExecuteScalarAsync<int>(
            """
            SELECT COUNT(*)
            FROM dbo.CourseLessons CL
            INNER JOIN dbo.SkillLevels LessonLevel
                ON LessonLevel.SkillLevelId = CL.SkillLevelId
            OUTER APPLY
            (
                SELECT MAX(CurrentLevel.LevelNumber) AS LevelNumber
                FROM dbo.LearnerSkills LS
                INNER JOIN dbo.SkillLevels CurrentLevel
                    ON CurrentLevel.SkillLevelId = LS.CurrentSkillLevelId
                WHERE LS.LearnerId = @LearnerId
                  AND LS.SkillId = CL.SkillId
                  AND LS.IsSkillVerified = 1
            ) VerifiedLevel
            WHERE CL.CourseId = @CourseId
              AND CL.SkillId IS NOT NULL
              AND
              (
                  NOT EXISTS
                  (
                      SELECT 1 FROM dbo.CourseLessonCompletions C
                      WHERE C.LearnerId = @LearnerId
                        AND C.LessonId = CL.LessonId
                  )
                  AND COALESCE(VerifiedLevel.LevelNumber, -1) <
                      LessonLevel.LevelNumber
              );
            """,
            new { LearnerId = learnerId, CourseId = courseId },
            transaction);

        if (missingLessons > 0) return false;

        var missingAssessments = await connection.ExecuteScalarAsync<bool>(
            """
            SELECT CASE WHEN EXISTS
            (
                SELECT 1
                FROM
                (
                    SELECT DISTINCT CL.SkillId, CL.SkillLevelId, SL.LevelNumber
                    FROM dbo.CourseLessons CL
                    INNER JOIN dbo.SkillLevels SL ON SL.SkillLevelId = CL.SkillLevelId
                    WHERE CL.CourseId = @CourseId
                      AND CL.SkillId IS NOT NULL
                      AND CL.SkillLevelId IS NOT NULL
                ) Stage
                OUTER APPLY
                (
                    SELECT MAX(CurrentLevel.LevelNumber) AS LevelNumber
                    FROM dbo.LearnerSkills LS
                    INNER JOIN dbo.SkillLevels CurrentLevel
                        ON CurrentLevel.SkillLevelId = LS.CurrentSkillLevelId
                    WHERE LS.LearnerId = @LearnerId
                      AND LS.SkillId = Stage.SkillId
                      AND LS.IsSkillVerified = 1
                ) VerifiedLevel
                WHERE COALESCE(VerifiedLevel.LevelNumber, -1) < Stage.LevelNumber
                  AND NOT EXISTS
                  (
                      SELECT 1
                      FROM dbo.Assessments A
                      INNER JOIN dbo.AssessmentVersions AV
                          ON AV.AssessmentId = A.AssessmentId
                      INNER JOIN dbo.AssessmentAttempts AA
                          ON AA.AssessmentVersionId = AV.AssessmentVersionId
                      WHERE A.SkillId = Stage.SkillId
                        AND A.AssessmentType = 'Skill'
                        AND AV.SkillLevelId = Stage.SkillLevelId
                        AND AV.VersionStatus = 'Published'
                        AND AA.LearnerId = @LearnerId
                        AND AA.IsPassed = 1
                  )
            ) THEN 1 ELSE 0 END;
            """,
            new { LearnerId = learnerId, CourseId = courseId },
            transaction);

        return !missingAssessments;
    }

    private static async Task UpdateCourseProgress(
        System.Data.IDbConnection connection,
        System.Data.IDbTransaction transaction,
        int learnerId,
        int courseId)
    {
        var percent = await connection.ExecuteScalarAsync<decimal>(
            """
            SELECT CASE WHEN COUNT(*) = 0 THEN 0
                ELSE ROUND(100.0 * SUM(CASE WHEN
                    EXISTS
                    (
                        SELECT 1 FROM dbo.CourseLessonCompletions C
                        WHERE C.LearnerId = @LearnerId
                          AND C.LessonId = CL.LessonId
                    )
                    OR EXISTS
                    (
                        SELECT 1
                        FROM dbo.LearnerSkills LS
                        INNER JOIN dbo.SkillLevels CurrentLevel
                            ON CurrentLevel.SkillLevelId = LS.CurrentSkillLevelId
                        INNER JOIN dbo.SkillLevels LessonLevel
                            ON LessonLevel.SkillLevelId = CL.SkillLevelId
                        WHERE LS.LearnerId = @LearnerId
                          AND LS.SkillId = CL.SkillId
                          AND LS.IsSkillVerified = 1
                          AND CurrentLevel.LevelNumber >= LessonLevel.LevelNumber
                    )
                    THEN 1 ELSE 0 END) / COUNT(*), 2)
            END
            FROM dbo.CourseLessons CL
            WHERE CL.CourseId = @CourseId
              AND CL.SkillId IS NOT NULL AND CL.SkillLevelId IS NOT NULL;
            """,
            new { LearnerId = learnerId, CourseId = courseId },
            transaction);

        await connection.ExecuteAsync(
            """
            UPDATE dbo.LearningProgress WITH (UPDLOCK, SERIALIZABLE)
            SET ProgressPercentage = CASE WHEN Status = 'Completed' THEN 100 ELSE @Percent END,
                Status = CASE WHEN Status = 'Completed' THEN 'Completed' ELSE 'InProgress' END,
                UpdatedAt = GETDATE()
            WHERE LearnerId = @LearnerId AND CourseId = @CourseId;

            IF @@ROWCOUNT = 0
                INSERT INTO dbo.LearningProgress
                    (LearnerId, CourseId, LearningPathId, ProgressPercentage, Status)
                VALUES
                    (@LearnerId, @CourseId, NULL, @Percent, 'InProgress');
            """,
            new { LearnerId = learnerId, CourseId = courseId, Percent = percent },
            transaction);
    }

    private int? GetLearnerId()
    {
        var value = User.FindFirstValue(ClaimTypes.NameIdentifier);
        return int.TryParse(value, out var learnerId) ? learnerId : null;
    }

    private sealed class CourseOverview
    {
        public int CourseId { get; set; }
        public string CourseName { get; set; } = "";
        public string? Description { get; set; }
        public string Difficulty { get; set; } = "";
        public decimal? DurationHours { get; set; }
        public int ProgressPercentage { get; set; }
        public int TotalLessons { get; set; }
        public int CompletedLessons { get; set; }
        public bool IsCompleted { get; set; }
        public List<CourseSkillOverview> Skills { get; set; } = [];
    }

    private sealed class CourseSkillOverview
    {
        public int CourseId { get; set; }
        public int SkillId { get; set; }
        public string SkillName { get; set; } = "";
        public string CurrentLevel { get; set; } = "";
        public string RequiredLevel { get; set; } = "";
    }

    private sealed class CourseDetails
    {
        public int CourseId { get; set; }
        public string CourseName { get; set; } = "";
        public string? Description { get; set; }
        public string Difficulty { get; set; } = "";
        public decimal? DurationHours { get; set; }
        public int? FinalAssessmentVersionId { get; set; }
        public int? FinalAssessmentId { get; set; }
        public string? FinalAssessmentName { get; set; }
    }

    private sealed class LessonDetails
    {
        public int LessonId { get; set; }
        public int CourseId { get; set; }
        public string LessonTitle { get; set; } = "";
        public string LessonContent { get; set; } = "";
        public int DisplayOrder { get; set; }
        public int? EstimatedMinutes { get; set; }
        public int SkillId { get; set; }
        public string SkillName { get; set; } = "";
        public int SkillLevelId { get; set; }
        public string SkillLevelName { get; set; } = "";
        public int LevelNumber { get; set; }
        public bool IsCompleted { get; set; }
        public bool IsSkippedByVerifiedSkill { get; set; }
    }

    private sealed class StageAssessment
    {
        public int SkillId { get; set; }
        public string SkillName { get; set; } = "";
        public int SkillLevelId { get; set; }
        public string SkillLevelName { get; set; } = "";
        public int LevelNumber { get; set; }
        public int? AssessmentId { get; set; }
        public int? AssessmentVersionId { get; set; }
        public string? AssessmentName { get; set; }
        public bool IsSkillLevelVerified { get; set; }
        public bool HasPublishedAssessment { get; set; }
        public bool LessonsComplete { get; set; }
        public bool IsAssessmentPassed { get; set; }
        public bool IsAssessmentUnlocked { get; set; }
    }
}
