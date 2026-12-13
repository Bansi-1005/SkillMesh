using System.Security.Claims;
using System.Data;
using Dapper;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SkillMesh.API.Data;

namespace SkillMesh.API.Controllers;

[ApiController]
[Authorize(Roles = "Learner")]
[Route("api/LearnerAssessment")]
public sealed class LearnerAssessmentController : ControllerBase
{
    private readonly DbConnectionFactory _connectionFactory;

    public LearnerAssessmentController(DbConnectionFactory connectionFactory)
    {
        _connectionFactory = connectionFactory;
    }

    [HttpGet("available")]
    public async Task<IActionResult> GetAvailable()
    {
        var learnerId = GetLearnerId();
        if (learnerId is null) return Unauthorized();

        using var connection = _connectionFactory.CreateConnection();
        var versions = await connection.QueryAsync<AssessmentVersionRow>(
            """
            SELECT
                A.AssessmentId,
                A.AssessmentType,
                A.SkillId,
                AV.AssessmentVersionId,
                AV.AssessmentName,
                AV.Description,
                AV.SkillLevelId,
                SL.LevelName AS SkillLevelName,
                AV.DurationMinutes,
                AV.PassingPercentage,
                AV.MaxAttempts,
                AV.RetakeWaitDays,
                S.SkillName,
                (SELECT COUNT(*) FROM dbo.AssessmentQuestions Q
                 WHERE Q.AssessmentVersionId = AV.AssessmentVersionId) AS QuestionCount
            FROM dbo.AssessmentVersions AV
            INNER JOIN dbo.Assessments A ON A.AssessmentId = AV.AssessmentId
            LEFT JOIN dbo.Skills S ON S.SkillId = A.SkillId
            LEFT JOIN dbo.SkillLevels SL ON SL.SkillLevelId = AV.SkillLevelId
            WHERE AV.VersionStatus = 'Published'
              AND A.IsActive = 1
              AND EXISTS
              (
                  SELECT 1 FROM dbo.AssessmentQuestions Q
                  WHERE Q.AssessmentVersionId = AV.AssessmentVersionId
              )
              AND
              (
                  (
                      A.AssessmentType = 'Skill'
                      AND AV.SkillLevelId IS NOT NULL
                      AND EXISTS
                      (
                          SELECT 1
                          FROM dbo.CourseLessons CL
                          INNER JOIN dbo.Courses C ON C.CourseId = CL.CourseId
                          WHERE C.IsPublished = 1
                            AND CL.SkillId = A.SkillId
                            AND CL.SkillLevelId = AV.SkillLevelId
                      )
                  )
                  OR
                  (
                      A.AssessmentType = 'MCQ'
                      AND EXISTS
                      (
                          SELECT 1 FROM dbo.Courses C
                          WHERE C.FinalAssessmentVersionId = AV.AssessmentVersionId
                            AND C.IsPublished = 1
                      )
                  )
              )
            ORDER BY A.AssessmentType, AV.AssessmentName;
            """);

        var results = new List<object>();
        foreach (var version in versions)
        {
            var courseIds = version.AssessmentType == "MCQ"
                ? (await connection.QueryAsync<int>(
                    """
                    SELECT CourseId FROM dbo.Courses
                    WHERE FinalAssessmentVersionId = @VersionId
                      AND IsPublished = 1;
                    """,
                    new { VersionId = version.AssessmentVersionId })).ToArray()
                : (await connection.QueryAsync<int>(
                    """
                    SELECT DISTINCT C.CourseId
                    FROM dbo.Courses C
                    INNER JOIN dbo.CourseLessons CL ON CL.CourseId = C.CourseId
                    WHERE C.IsPublished = 1
                      AND CL.SkillId = @SkillId
                      AND CL.SkillLevelId = @SkillLevelId;
                    """,
                    new
                    {
                        version.SkillId,
                        version.SkillLevelId
                    })).ToArray();

            var eligibleCourseId = (int?)null;
            foreach (var courseId in courseIds)
            {
                if (!await IsRecommendedCourse(connection, learnerId.Value, courseId))
                    continue;

                var unlocked = version.AssessmentType == "MCQ"
                    ? await IsFinalAssessmentUnlocked(connection, learnerId.Value, courseId)
                    : await IsStageAssessmentUnlocked(
                        connection,
                        learnerId.Value,
                        courseId,
                        version.SkillId!.Value,
                        version.SkillLevelId!.Value);

                if (unlocked)
                {
                    eligibleCourseId = courseId;
                    break;
                }
            }

            var attemptSummary = await connection.QuerySingleAsync<AttemptSummary>(
                """
                SELECT
                    COUNT(*) AS AttemptCount,
                    MAX(CompletedAt) AS LastCompletedAt,
                    CAST(MAX(CASE WHEN IsPassed = 1 THEN 1 ELSE 0 END) AS bit) AS IsPassed
                FROM dbo.AssessmentAttempts
                WHERE LearnerId = @LearnerId
                  AND AssessmentVersionId = @VersionId;
                """,
                new { LearnerId = learnerId.Value, VersionId = version.AssessmentVersionId });

            var remaining = Math.Max(0, version.MaxAttempts - attemptSummary.AttemptCount);
            var waitIsOver = attemptSummary.LastCompletedAt is null
                || version.RetakeWaitDays == 0
                || attemptSummary.LastCompletedAt.Value.AddDays(version.RetakeWaitDays) <= DateTime.UtcNow;
            var canStart = eligibleCourseId is not null
                && !attemptSummary.IsPassed
                && remaining > 0
                && waitIsOver;

            var message = attemptSummary.IsPassed
                ? "You have passed this assessment."
                : eligibleCourseId is null
                    ? "Complete this stage's lessons and prior assessments to unlock it."
                    : remaining == 0
                        ? "You have reached the maximum number of attempts."
                        : !waitIsOver
                            ? $"You can retry after {attemptSummary.LastCompletedAt!.Value.AddDays(version.RetakeWaitDays):g}."
                            : "All required lessons are complete. You can start this assessment.";

            results.Add(new
            {
                version.AssessmentId,
                version.AssessmentVersionId,
                version.AssessmentName,
                version.Description,
                version.AssessmentType,
                version.SkillName,
                version.SkillLevelName,
                version.DurationMinutes,
                version.PassingPercentage,
                version.QuestionCount,
                IsFinalAssessment = version.AssessmentType == "MCQ",
                CanStart = canStart,
                EligibilityMessage = message,
                RemainingAttempts = remaining,
                CourseId = eligibleCourseId
            });
        }

        return Ok(results);
    }

    [HttpPost("start/{assessmentId:int}")]
    public async Task<IActionResult> Start(int assessmentId)
    {
        var learnerId = GetLearnerId();
        if (learnerId is null) return Unauthorized();

        using var connection = _connectionFactory.CreateConnection();
        connection.Open();
        using var transaction = connection.BeginTransaction(IsolationLevel.Serializable);

        var version = await connection.QuerySingleOrDefaultAsync<AssessmentVersionRow>(
            """
            SELECT TOP (1)
                A.AssessmentId,
                A.AssessmentType,
                A.SkillId,
                AV.AssessmentVersionId,
                AV.AssessmentName,
                AV.DurationMinutes,
                AV.PassingPercentage,
                AV.MaxAttempts,
                AV.RetakeWaitDays,
                AV.SkillLevelId
            FROM dbo.AssessmentVersions AV
            INNER JOIN dbo.Assessments A ON A.AssessmentId = AV.AssessmentId
            WHERE A.AssessmentId = @AssessmentId
              AND A.IsActive = 1
              AND AV.VersionStatus = 'Published'
            ORDER BY AV.VersionNumber DESC;
            """,
            new { AssessmentId = assessmentId },
            transaction);

        if (version is null)
        {
            transaction.Rollback();
            return NotFound("Published assessment not found.");
        }

        var courseId = await FindEligibleCourse(
            connection,
            transaction,
            learnerId.Value,
            version);

        if (courseId is null)
        {
            transaction.Rollback();
            return Conflict(new
            {
                message = "Complete this skill stage's lessons and pass all earlier skill assessments before starting this assessment."
            });
        }

        var existingAttempt = await connection.QuerySingleOrDefaultAsync<AttemptSession>(
            """
            SELECT TOP (1)
                AssessmentAttemptId,
                AttemptNumber,
                AttemptedAt,
                AttemptStatus,
                CourseId
            FROM dbo.AssessmentAttempts WITH (UPDLOCK, HOLDLOCK)
            WHERE LearnerId = @LearnerId
              AND AssessmentVersionId = @VersionId
              AND AttemptStatus = 'InProgress'
            ORDER BY AttemptNumber DESC;
            """,
            new { LearnerId = learnerId.Value, VersionId = version.AssessmentVersionId },
            transaction);

        if (existingAttempt is not null)
        {
            transaction.Commit();
            return Ok(ToSession(version, existingAttempt));
        }

        var summary = await connection.QuerySingleAsync<AttemptSummary>(
            """
            SELECT
                COUNT(*) AS AttemptCount,
                MAX(CompletedAt) AS LastCompletedAt,
                CAST(MAX(CASE WHEN IsPassed = 1 THEN 1 ELSE 0 END) AS bit) AS IsPassed
            FROM dbo.AssessmentAttempts WITH (UPDLOCK, HOLDLOCK)
            WHERE LearnerId = @LearnerId
              AND AssessmentVersionId = @VersionId;
            """,
            new { LearnerId = learnerId.Value, VersionId = version.AssessmentVersionId },
            transaction);

        if (summary.IsPassed)
        {
            transaction.Rollback();
            return Conflict("You have already passed this assessment.");
        }

        if (summary.AttemptCount >= version.MaxAttempts)
        {
            transaction.Rollback();
            return Conflict("You have reached the maximum number of attempts.");
        }

        if (summary.LastCompletedAt is not null
            && version.RetakeWaitDays > 0
            && summary.LastCompletedAt.Value.AddDays(version.RetakeWaitDays) > DateTime.UtcNow)
        {
            transaction.Rollback();
            return Conflict($"You can retry after {summary.LastCompletedAt.Value.AddDays(version.RetakeWaitDays):g}.");
        }

        var jobRoleId = await connection.ExecuteScalarAsync<int?>(
            "SELECT JobRoleId FROM dbo.LearnerCareerGoals WHERE LearnerId = @LearnerId;",
            new { LearnerId = learnerId.Value },
            transaction);

        var attemptId = await connection.ExecuteScalarAsync<int>(
            """
            INSERT INTO dbo.AssessmentAttempts
            (
                AssessmentId, LearnerId, Score, IsPassed, AssessmentVersionId,
                AttemptNumber, AttemptStatus, SkillLevelAchievedId, CompletedAt,
                JobRoleId, CourseId
            )
            VALUES
            (
                @AssessmentId, @LearnerId, 0, 0, @VersionId,
                @AttemptNumber, 'InProgress', NULL, NULL, @JobRoleId, @CourseId
            );
            SELECT CAST(SCOPE_IDENTITY() AS int);
            """,
            new
            {
                AssessmentId = version.AssessmentId,
                LearnerId = learnerId.Value,
                VersionId = version.AssessmentVersionId,
                AttemptNumber = summary.AttemptCount + 1,
                JobRoleId = jobRoleId,
                CourseId = courseId
            },
            transaction);

        var attempt = new AttemptSession
        {
            AssessmentAttemptId = attemptId,
            AttemptNumber = summary.AttemptCount + 1,
            AttemptedAt = DateTime.UtcNow,
            AttemptStatus = "InProgress",
            CourseId = courseId
        };

        transaction.Commit();
        return Ok(ToSession(version, attempt));
    }

    [HttpGet("attempt/{attemptId:int}/questions")]
    public async Task<IActionResult> GetAttemptQuestions(int attemptId)
    {
        var learnerId = GetLearnerId();
        if (learnerId is null) return Unauthorized();

        using var connection = _connectionFactory.CreateConnection();
        var versionId = await connection.ExecuteScalarAsync<int?>(
            """
            SELECT AssessmentVersionId
            FROM dbo.AssessmentAttempts
            WHERE AssessmentAttemptId = @AttemptId
              AND LearnerId = @LearnerId
              AND AttemptStatus = 'InProgress';
            """,
            new { AttemptId = attemptId, LearnerId = learnerId.Value });

        if (versionId is null) return NotFound("Active assessment attempt not found.");

        var questions = await connection.QueryAsync(
            """
            SELECT
                QuestionId AS QuestionId,
                ROW_NUMBER() OVER (ORDER BY QuestionId) AS QuestionNumber,
                QuestionText,
                OptionA,
                OptionB,
                OptionC,
                OptionD
            FROM dbo.AssessmentQuestions
            WHERE AssessmentVersionId = @VersionId
            ORDER BY QuestionId;
            """,
            new { VersionId = versionId.Value });

        return Ok(questions);
    }

    [HttpPost("attempt/{attemptId:int}/submit")]
    public Task<IActionResult> Submit(
        int attemptId,
        [FromBody] SubmitAssessmentRequest request) =>
        CompleteAttempt(attemptId, request, isTimeout: false);

    [HttpPost("attempt/{attemptId:int}/timeout")]
    public Task<IActionResult> Timeout(
        int attemptId,
        [FromBody] SubmitAssessmentRequest request) =>
        CompleteAttempt(attemptId, request, isTimeout: true);

    [HttpGet("results")]
    public async Task<IActionResult> GetResults()
    {
        var learnerId = GetLearnerId();
        if (learnerId is null) return Unauthorized();

        using var connection = _connectionFactory.CreateConnection();
        var results = await connection.QueryAsync(
            """
            SELECT TOP (50)
                AA.AssessmentAttemptId,
                AA.AssessmentId,
                AA.AssessmentVersionId,
                AV.AssessmentName,
                A.AssessmentType,
                AA.Score,
                AA.IsPassed,
                AA.AttemptNumber,
                AA.AttemptStatus,
                AA.AttemptedAt,
                AA.CompletedAt,
                AV.PassingPercentage,
                AA.SkillLevelAchievedId,
                AchievedLevel.LevelName AS SkillLevelAchievedName,
                Counts.CorrectAnswers,
                Counts.TotalQuestions,
                Course.CourseId,
                Course.CourseName,
                CAST(CASE WHEN A.AssessmentType = 'MCQ'
                          AND AA.IsPassed = 1
                          AND Course.CourseId IS NOT NULL
                          THEN 1 ELSE 0 END AS bit) AS IsCourseCompleted
            FROM dbo.AssessmentAttempts AA
            INNER JOIN dbo.Assessments A ON A.AssessmentId = AA.AssessmentId
            INNER JOIN dbo.AssessmentVersions AV
                ON AV.AssessmentVersionId = AA.AssessmentVersionId
            LEFT JOIN dbo.SkillLevels AchievedLevel
                ON AchievedLevel.SkillLevelId = AA.SkillLevelAchievedId
            OUTER APPLY
            (
                SELECT
                    SUM(CASE WHEN Answer.IsCorrect = 1 THEN 1 ELSE 0 END) AS CorrectAnswers,
                    COUNT(*) AS TotalQuestions
                FROM dbo.AssessmentAttemptAnswers Answer
                WHERE Answer.AssessmentAttemptId = AA.AssessmentAttemptId
            ) Counts
            LEFT JOIN dbo.Courses Course ON Course.CourseId = AA.CourseId
            WHERE AA.LearnerId = @LearnerId
              AND AA.AttemptStatus <> 'InProgress'
            ORDER BY COALESCE(AA.CompletedAt, AA.AttemptedAt) DESC;
            """,
            new { LearnerId = learnerId.Value });

        return Ok(results);
    }

    private async Task<IActionResult> CompleteAttempt(
        int attemptId,
        SubmitAssessmentRequest request,
        bool isTimeout)
    {
        var learnerId = GetLearnerId();
        if (learnerId is null) return Unauthorized();

        var answers = request.Answers ?? [];
        if (answers.Any(answer =>
                answer.QuestionId <= 0 ||
                answer.SelectedOption is not ("A" or "B" or "C" or "D"))
            || answers.Select(answer => answer.QuestionId).Distinct().Count() != answers.Count)
        {
            return BadRequest("Answers contain an invalid question or option.");
        }

        using var connection = _connectionFactory.CreateConnection();
        connection.Open();
        using var transaction = connection.BeginTransaction(IsolationLevel.Serializable);

        var attempt = await connection.QuerySingleOrDefaultAsync<AttemptForSubmission>(
            """
            SELECT
                AA.AssessmentAttemptId,
                AA.AssessmentId,
                AA.AssessmentVersionId,
                AA.AttemptNumber,
                AA.AttemptStatus,
                A.AssessmentType,
                A.SkillId,
                AV.AssessmentName,
                AV.SkillLevelId,
                AV.PassingPercentage,
                AA.CourseId
            FROM dbo.AssessmentAttempts AA WITH (UPDLOCK, HOLDLOCK)
            INNER JOIN dbo.Assessments A ON A.AssessmentId = AA.AssessmentId
            INNER JOIN dbo.AssessmentVersions AV
                ON AV.AssessmentVersionId = AA.AssessmentVersionId
            WHERE AA.AssessmentAttemptId = @AttemptId
              AND AA.LearnerId = @LearnerId;
            """,
            new { AttemptId = attemptId, LearnerId = learnerId.Value },
            transaction);

        if (attempt is null || attempt.AttemptStatus != "InProgress")
        {
            transaction.Rollback();
            return NotFound("Active assessment attempt not found.");
        }

        var questions = (await connection.QueryAsync<QuestionForScoring>(
            """
            SELECT QuestionId, CorrectOption
            FROM dbo.AssessmentQuestions
            WHERE AssessmentVersionId = @VersionId;
            """,
            new { VersionId = attempt.AssessmentVersionId },
            transaction)).ToDictionary(question => question.QuestionId);

        if (questions.Count == 0)
        {
            transaction.Rollback();
            return Conflict("This assessment has no questions.");
        }

        if (answers.Any(answer => !questions.ContainsKey(answer.QuestionId)))
        {
            transaction.Rollback();
            return BadRequest("An answer does not belong to this assessment.");
        }

        if (!isTimeout && answers.Count != questions.Count)
        {
            transaction.Rollback();
            return BadRequest("Answer every question before submitting.");
        }

        var correctAnswers = answers.Count(answer =>
            questions[answer.QuestionId].CorrectOption == answer.SelectedOption);
        var score = decimal.Round(100m * correctAnswers / questions.Count, 2);
        var passingPercentage = attempt.PassingPercentage ?? 70m;
        var isPassed = !isTimeout && score >= passingPercentage;
        var status = isTimeout ? "Expired" : "Submitted";

        foreach (var answer in answers)
        {
            await connection.ExecuteAsync(
                """
                INSERT INTO dbo.AssessmentAttemptAnswers
                    (AssessmentAttemptId, QuestionId, SelectedOption, IsCorrect)
                VALUES
                    (@AttemptId, @QuestionId, @SelectedOption, @IsCorrect);
                """,
                new
                {
                    AttemptId = attemptId,
                    answer.QuestionId,
                    answer.SelectedOption,
                    IsCorrect = questions[answer.QuestionId].CorrectOption
                                == answer.SelectedOption
                },
                transaction);
        }

        var achievedLevelId = isPassed && attempt.AssessmentType == "Skill"
            ? attempt.SkillLevelId
            : null;

        await connection.ExecuteAsync(
            """
            UPDATE dbo.AssessmentAttempts
            SET Score = @Score,
                IsPassed = @IsPassed,
                AttemptStatus = @Status,
                SkillLevelAchievedId = @SkillLevelAchievedId,
                CompletedAt = GETDATE()
            WHERE AssessmentAttemptId = @AttemptId
              AND LearnerId = @LearnerId
              AND AttemptStatus = 'InProgress';
            """,
            new
            {
                AttemptId = attemptId,
                LearnerId = learnerId.Value,
                Score = score,
                IsPassed = isPassed,
                Status = status,
                SkillLevelAchievedId = achievedLevelId
            },
            transaction);

        if (isPassed && attempt.AssessmentType == "Skill"
            && attempt.SkillId is not null && achievedLevelId is not null)
        {
            await VerifySkill(
                connection,
                transaction,
                learnerId.Value,
                attempt.SkillId.Value,
                achievedLevelId.Value);
        }

        if (isPassed && attempt.AssessmentType == "MCQ" && attempt.CourseId is not null)
        {
            await connection.ExecuteAsync(
                """
                UPDATE dbo.LearningProgress
                SET ProgressPercentage = 100, Status = 'Completed', UpdatedAt = GETDATE()
                WHERE LearnerId = @LearnerId AND CourseId = @CourseId;

                IF @@ROWCOUNT = 0
                    INSERT INTO dbo.LearningProgress
                        (LearnerId, CourseId, LearningPathId, ProgressPercentage, Status)
                    VALUES (@LearnerId, @CourseId, NULL, 100, 'Completed');
                """,
                new { LearnerId = learnerId.Value, CourseId = attempt.CourseId },
                transaction);
        }

        var achievedName = achievedLevelId is null
            ? null
            : await connection.ExecuteScalarAsync<string?>(
                "SELECT LevelName FROM dbo.SkillLevels WHERE SkillLevelId = @SkillLevelId;",
                new { SkillLevelId = achievedLevelId },
                transaction);

        var courseName = attempt.CourseId is null
            ? null
            : await connection.ExecuteScalarAsync<string?>(
                "SELECT CourseName FROM dbo.Courses WHERE CourseId = @CourseId;",
                new { CourseId = attempt.CourseId },
                transaction);

        transaction.Commit();

        return Ok(new
        {
            assessmentAttemptId = attemptId,
            assessmentName = attempt.AssessmentName,
            assessmentType = attempt.AssessmentType,
            score,
            isPassed,
            correctAnswers,
            totalQuestions = questions.Count,
            passingPercentage,
            attemptNumber = attempt.AttemptNumber,
            attemptStatus = status,
            skillLevelAchievedId = achievedLevelId,
            skillLevelAchievedName = achievedName,
            isFinalAssessment = attempt.AssessmentType == "MCQ",
            isCourseCompleted = isPassed && attempt.AssessmentType == "MCQ",
            courseId = attempt.CourseId,
            courseName
        });
    }

    private static async Task VerifySkill(
        IDbConnection connection,
        IDbTransaction transaction,
        int learnerId,
        int skillId,
        int skillLevelId)
    {
        await connection.ExecuteAsync(
            """
            UPDATE dbo.LearnerSkills
            SET CurrentSkillLevelId = @SkillLevelId,
                SelfReportedSkillLevelId = COALESCE(SelfReportedSkillLevelId, @SkillLevelId),
                IsSkillVerified = 1,
                LastAssessedAt = GETDATE()
            WHERE LearnerId = @LearnerId
              AND SkillId = @SkillId
              AND
              (
                  IsSkillVerified = 0
                  OR NOT EXISTS
                  (
                      SELECT 1
                      FROM dbo.SkillLevels ExistingLevel
                      INNER JOIN dbo.SkillLevels NewLevel
                          ON NewLevel.SkillLevelId = @SkillLevelId
                      WHERE ExistingLevel.SkillLevelId = LearnerSkills.CurrentSkillLevelId
                        AND ExistingLevel.LevelNumber > NewLevel.LevelNumber
                  )
              );

            IF @@ROWCOUNT = 0
               AND NOT EXISTS
               (
                   SELECT 1 FROM dbo.LearnerSkills
                   WHERE LearnerId = @LearnerId AND SkillId = @SkillId
               )
            BEGIN
                INSERT INTO dbo.LearnerSkills
                (
                    LearnerId, SkillId, CurrentSkillLevelId,
                    SelfReportedSkillLevelId, IsSkillVerified, LastAssessedAt
                )
                VALUES
                (
                    @LearnerId, @SkillId, @SkillLevelId,
                    @SkillLevelId, 1, GETDATE()
                );
            END;
            """,
            new { LearnerId = learnerId, SkillId = skillId, SkillLevelId = skillLevelId },
            transaction);
    }

    private async Task<int?> FindEligibleCourse(
        IDbConnection connection,
        IDbTransaction transaction,
        int learnerId,
        AssessmentVersionRow version)
    {
        if (version.AssessmentType == "MCQ")
        {
            var courseIds = await connection.QueryAsync<int>(
                """
                SELECT CourseId FROM dbo.Courses
                WHERE FinalAssessmentVersionId = @VersionId AND IsPublished = 1;
                """,
                new { VersionId = version.AssessmentVersionId },
                transaction);

            foreach (var courseId in courseIds)
            {
                if (await IsRecommendedCourse(connection, learnerId, courseId, transaction)
                    && await IsFinalAssessmentUnlocked(connection, learnerId, courseId, transaction))
                    return courseId;
            }

            return null;
        }

        if (version.AssessmentType != "Skill"
            || version.SkillId is null
            || version.SkillLevelId is null)
            return null;

        var skillCourseIds = await connection.QueryAsync<int>(
            """
            SELECT DISTINCT C.CourseId
            FROM dbo.Courses C
            INNER JOIN dbo.CourseLessons CL ON CL.CourseId = C.CourseId
            WHERE C.IsPublished = 1
              AND CL.SkillId = @SkillId
              AND CL.SkillLevelId = @SkillLevelId;
            """,
            new
            {
                version.SkillId,
                version.SkillLevelId
            },
            transaction);

        foreach (var courseId in skillCourseIds)
        {
            if (await IsRecommendedCourse(connection, learnerId, courseId, transaction)
                && await IsStageAssessmentUnlocked(
                    connection,
                    learnerId,
                    courseId,
                    version.SkillId.Value,
                    version.SkillLevelId.Value,
                    transaction))
                return courseId;
        }

        return null;
    }

    private static async Task<bool> IsRecommendedCourse(
        IDbConnection connection,
        int learnerId,
        int courseId,
        IDbTransaction? transaction = null) =>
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

    private static async Task<bool> IsStageAssessmentUnlocked(
        IDbConnection connection,
        int learnerId,
        int courseId,
        int skillId,
        int skillLevelId,
        IDbTransaction? transaction = null) =>
        await connection.ExecuteScalarAsync<bool>(
            """
            SELECT CASE WHEN
                EXISTS
                (
                    SELECT 1 FROM dbo.CourseLessons
                    WHERE CourseId = @CourseId
                      AND SkillId = @SkillId
                      AND SkillLevelId = @SkillLevelId
                )
                AND NOT EXISTS
                (
                    SELECT 1
                    FROM dbo.CourseLessons CurrentLesson
                    INNER JOIN dbo.SkillLevels CurrentLevel
                        ON CurrentLevel.SkillLevelId = CurrentLesson.SkillLevelId
                    OUTER APPLY
                    (
                        SELECT MAX(L.LevelNumber) AS LevelNumber
                        FROM dbo.LearnerSkills LS
                        INNER JOIN dbo.SkillLevels L
                            ON L.SkillLevelId = LS.CurrentSkillLevelId
                        WHERE LS.LearnerId = @LearnerId
                          AND LS.SkillId = CurrentLesson.SkillId
                          AND LS.IsSkillVerified = 1
                    ) VerifiedLevel
                    WHERE CurrentLesson.CourseId = @CourseId
                      AND CurrentLesson.SkillId = @SkillId
                      AND CurrentLesson.SkillLevelId = @SkillLevelId
                      AND COALESCE(VerifiedLevel.LevelNumber, -1) <
                          CurrentLevel.LevelNumber
                      AND NOT EXISTS
                      (
                          SELECT 1 FROM dbo.CourseLessonCompletions C
                          WHERE C.LearnerId = @LearnerId
                            AND C.LessonId = CurrentLesson.LessonId
                      )
                )
                AND NOT EXISTS
                (
                    SELECT 1
                    FROM
                    (
                        SELECT DISTINCT Previous.SkillLevelId, PreviousLevel.LevelNumber
                        FROM dbo.CourseLessons Previous
                        INNER JOIN dbo.SkillLevels PreviousLevel
                            ON PreviousLevel.SkillLevelId = Previous.SkillLevelId
                        INNER JOIN dbo.SkillLevels CurrentLevel
                            ON CurrentLevel.SkillLevelId = @SkillLevelId
                        WHERE Previous.CourseId = @CourseId
                          AND Previous.SkillId = @SkillId
                          AND PreviousLevel.LevelNumber < CurrentLevel.LevelNumber
                    ) Earlier
                    OUTER APPLY
                    (
                        SELECT MAX(L.LevelNumber) AS LevelNumber
                        FROM dbo.LearnerSkills LS
                        INNER JOIN dbo.SkillLevels L
                            ON L.SkillLevelId = LS.CurrentSkillLevelId
                        WHERE LS.LearnerId = @LearnerId
                          AND LS.SkillId = @SkillId
                          AND LS.IsSkillVerified = 1
                    ) VerifiedLevel
                    WHERE COALESCE(VerifiedLevel.LevelNumber, -1) <
                          Earlier.LevelNumber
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
                )
                THEN 1 ELSE 0 END;
            """,
            new
            {
                LearnerId = learnerId,
                CourseId = courseId,
                SkillId = skillId,
                SkillLevelId = skillLevelId
            },
            transaction);

    private static async Task<bool> IsFinalAssessmentUnlocked(
        IDbConnection connection,
        int learnerId,
        int courseId,
        IDbTransaction? transaction = null) =>
        await connection.ExecuteScalarAsync<bool>(
            """
            SELECT CASE WHEN
                EXISTS
                (
                    SELECT 1 FROM dbo.Courses
                    WHERE CourseId = @CourseId
                      AND FinalAssessmentVersionId IS NOT NULL
                )
                AND NOT EXISTS
                (
                    SELECT 1
                    FROM dbo.CourseLessons CL
                    INNER JOIN dbo.SkillLevels LessonLevel
                        ON LessonLevel.SkillLevelId = CL.SkillLevelId
                    OUTER APPLY
                    (
                        SELECT MAX(L.LevelNumber) AS LevelNumber
                        FROM dbo.LearnerSkills LS
                        INNER JOIN dbo.SkillLevels L
                            ON L.SkillLevelId = LS.CurrentSkillLevelId
                        WHERE LS.LearnerId = @LearnerId
                          AND LS.SkillId = CL.SkillId
                          AND LS.IsSkillVerified = 1
                    ) VerifiedLevel
                    WHERE CL.CourseId = @CourseId
                      AND COALESCE(VerifiedLevel.LevelNumber, -1) <
                          LessonLevel.LevelNumber
                      AND NOT EXISTS
                      (
                          SELECT 1 FROM dbo.CourseLessonCompletions C
                          WHERE C.LearnerId = @LearnerId
                            AND C.LessonId = CL.LessonId
                      )
                )
                AND NOT EXISTS
                (
                    SELECT 1
                    FROM
                    (
                        SELECT DISTINCT CL.SkillId, CL.SkillLevelId, SL.LevelNumber
                        FROM dbo.CourseLessons CL
                        INNER JOIN dbo.SkillLevels SL ON SL.SkillLevelId = CL.SkillLevelId
                        WHERE CL.CourseId = @CourseId
                    ) Stage
                    OUTER APPLY
                    (
                        SELECT MAX(L.LevelNumber) AS LevelNumber
                        FROM dbo.LearnerSkills LS
                        INNER JOIN dbo.SkillLevels L
                            ON L.SkillLevelId = LS.CurrentSkillLevelId
                        WHERE LS.LearnerId = @LearnerId
                          AND LS.SkillId = Stage.SkillId
                          AND LS.IsSkillVerified = 1
                    ) VerifiedLevel
                    WHERE COALESCE(VerifiedLevel.LevelNumber, -1) <
                          Stage.LevelNumber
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
                )
                THEN 1 ELSE 0 END;
            """,
            new { LearnerId = learnerId, CourseId = courseId },
            transaction);

    private static object ToSession(AssessmentVersionRow version, AttemptSession attempt) => new
    {
        assessmentAttemptId = attempt.AssessmentAttemptId,
        assessmentId = version.AssessmentId,
        assessmentVersionId = version.AssessmentVersionId,
        assessmentName = version.AssessmentName,
        assessmentType = version.AssessmentType,
        attemptNumber = attempt.AttemptNumber,
        courseId = attempt.CourseId,
        durationMinutes = version.DurationMinutes,
        expiresAt = version.DurationMinutes is null
            ? (DateTime?)null
            : attempt.AttemptedAt.AddMinutes(version.DurationMinutes.Value)
    };

    private int? GetLearnerId()
    {
        var value = User.FindFirstValue(ClaimTypes.NameIdentifier);
        return int.TryParse(value, out var learnerId) ? learnerId : null;
    }

    public sealed class SubmitAssessmentRequest
    {
        public List<AnswerRequest>? Answers { get; set; }
    }

    public sealed class AnswerRequest
    {
        public int QuestionId { get; set; }
        public string SelectedOption { get; set; } = "";
    }

    private sealed class AssessmentVersionRow
    {
        public int AssessmentId { get; set; }
        public string AssessmentType { get; set; } = "";
        public int? SkillId { get; set; }
        public int AssessmentVersionId { get; set; }
        public string AssessmentName { get; set; } = "";
        public string? Description { get; set; }
        public int? SkillLevelId { get; set; }
        public string? SkillLevelName { get; set; }
        public int? DurationMinutes { get; set; }
        public decimal? PassingPercentage { get; set; }
        public int MaxAttempts { get; set; }
        public int RetakeWaitDays { get; set; }
        public string? SkillName { get; set; }
        public int QuestionCount { get; set; }
    }

    private sealed class AttemptSummary
    {
        public int AttemptCount { get; set; }
        public DateTime? LastCompletedAt { get; set; }
        public bool IsPassed { get; set; }
    }

    private sealed class AttemptSession
    {
        public int AssessmentAttemptId { get; set; }
        public int AttemptNumber { get; set; }
        public DateTime AttemptedAt { get; set; }
        public string AttemptStatus { get; set; } = "";
        public int? CourseId { get; set; }
    }

    private sealed class AttemptForSubmission
    {
        public int AssessmentAttemptId { get; set; }
        public int AssessmentId { get; set; }
        public int AssessmentVersionId { get; set; }
        public int AttemptNumber { get; set; }
        public string AttemptStatus { get; set; } = "";
        public string AssessmentType { get; set; } = "";
        public int? SkillId { get; set; }
        public string AssessmentName { get; set; } = "";
        public int? SkillLevelId { get; set; }
        public decimal? PassingPercentage { get; set; }
        public int? CourseId { get; set; }
    }

    private sealed class QuestionForScoring
    {
        public int QuestionId { get; set; }
        public string CorrectOption { get; set; } = "";
    }
}
