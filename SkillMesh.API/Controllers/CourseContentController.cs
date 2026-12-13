using Dapper;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SkillMesh.API.Data;

namespace SkillMesh.API.Controllers;

[ApiController]
[Authorize(Roles = "Admin,Super Admin")]
[Route("api/Course")]
public sealed class CourseContentController : ControllerBase
{
    private readonly DbConnectionFactory _connectionFactory;

    public CourseContentController(DbConnectionFactory connectionFactory)
    {
        _connectionFactory = connectionFactory;
    }

    [HttpGet("skills")]
    public async Task<IActionResult> GetSkills()
    {
        using var connection = _connectionFactory.CreateConnection();
        var skills = await connection.QueryAsync(
            """
            SELECT SkillId, SkillName
            FROM dbo.Skills
            WHERE IsActive = 1
            ORDER BY SkillName;
            """);

        return Ok(skills);
    }

    [HttpGet("{courseId:int}/lessons")]
    public async Task<IActionResult> GetLessons(int courseId)
    {
        using var connection = _connectionFactory.CreateConnection();
        var lessons = await connection.QueryAsync(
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
                SL.LevelNumber
            FROM dbo.CourseLessons CL
            LEFT JOIN dbo.Skills S ON S.SkillId = CL.SkillId
            LEFT JOIN dbo.SkillLevels SL ON SL.SkillLevelId = CL.SkillLevelId
            WHERE CL.CourseId = @CourseId
            ORDER BY CL.DisplayOrder, CL.LessonId;
            """,
            new { CourseId = courseId });

        return Ok(lessons);
    }

    [HttpPost("{courseId:int}/lessons")]
    public async Task<IActionResult> CreateLesson(
        int courseId,
        [FromBody] CourseLessonRequest request)
    {
        if (!IsValidLesson(request)) return BadRequest("Lesson title, content, order, skill, and skill level are required.");

        using var connection = _connectionFactory.CreateConnection();
        var course = await connection.QuerySingleOrDefaultAsync<CourseDifficulty>(
            "SELECT CourseId, Difficulty FROM dbo.Courses WHERE CourseId = @CourseId;",
            new { CourseId = courseId });

        if (course is null) return NotFound("Course not found.");
        if (!await IsValidCourseStage(connection, course, request.SkillId, request.SkillLevelId))
            return BadRequest("The selected skill must belong to this course, and the level must match its course difficulty.");

        try
        {
            var lessonId = await connection.ExecuteScalarAsync<int>(
                """
                INSERT INTO dbo.CourseLessons
                (
                    CourseId, LessonTitle, LessonContent, DisplayOrder,
                    EstimatedMinutes, SkillId, SkillLevelId
                )
                VALUES
                (
                    @CourseId, @LessonTitle, @LessonContent, @DisplayOrder,
                    @EstimatedMinutes, @SkillId, @SkillLevelId
                );
                SELECT CAST(SCOPE_IDENTITY() AS int);
                """,
                new
                {
                    CourseId = courseId,
                    request.LessonTitle,
                    request.LessonContent,
                    request.DisplayOrder,
                    request.EstimatedMinutes,
                    request.SkillId,
                    request.SkillLevelId
                });

            return Ok(new { lessonId });
        }
        catch (Microsoft.Data.SqlClient.SqlException ex) when (ex.Number is 2601 or 2627)
        {
            return Conflict("A lesson already uses that display order in this course.");
        }
    }

    [HttpPut("lessons/{lessonId:int}")]
    public async Task<IActionResult> UpdateLesson(
        int lessonId,
        [FromBody] CourseLessonRequest request)
    {
        if (!IsValidLesson(request)) return BadRequest("Lesson title, content, order, skill, and skill level are required.");

        using var connection = _connectionFactory.CreateConnection();
        var lesson = await connection.QuerySingleOrDefaultAsync<CourseDifficulty>(
            """
            SELECT C.CourseId, C.Difficulty
            FROM dbo.CourseLessons CL
            INNER JOIN dbo.Courses C ON C.CourseId = CL.CourseId
            WHERE CL.LessonId = @LessonId;
            """,
            new { LessonId = lessonId });

        if (lesson is null) return NotFound("Lesson not found.");
        if (!await IsValidCourseStage(connection, lesson, request.SkillId, request.SkillLevelId))
            return BadRequest("The selected skill must belong to this course, and the level must match its course difficulty.");

        var rows = await connection.ExecuteAsync(
            """
            UPDATE dbo.CourseLessons
            SET LessonTitle = @LessonTitle,
                LessonContent = @LessonContent,
                DisplayOrder = @DisplayOrder,
                EstimatedMinutes = @EstimatedMinutes,
                SkillId = @SkillId,
                SkillLevelId = @SkillLevelId
            WHERE LessonId = @LessonId;
            """,
            new
            {
                LessonId = lessonId,
                request.LessonTitle,
                request.LessonContent,
                request.DisplayOrder,
                request.EstimatedMinutes,
                request.SkillId,
                request.SkillLevelId
            });

        return rows == 0 ? NotFound("Lesson not found.") : NoContent();
    }

    [HttpDelete("lessons/{lessonId:int}")]
    public async Task<IActionResult> DeleteLesson(int lessonId)
    {
        using var connection = _connectionFactory.CreateConnection();
        connection.Open();
        using var transaction = connection.BeginTransaction();

        await connection.ExecuteAsync(
            "DELETE FROM dbo.CourseLessonCompletions WHERE LessonId = @LessonId;",
            new { LessonId = lessonId },
            transaction);

        var rows = await connection.ExecuteAsync(
            "DELETE FROM dbo.CourseLessons WHERE LessonId = @LessonId;",
            new { LessonId = lessonId },
            transaction);

        transaction.Commit();
        return rows == 0 ? NotFound("Lesson not found.") : NoContent();
    }

    [HttpPut("{courseId:int}/publish")]
    public async Task<IActionResult> SetPublished(int courseId, [FromQuery] bool value)
    {
        using var connection = _connectionFactory.CreateConnection();

        if (value)
        {
            var ready = await connection.ExecuteScalarAsync<bool>(
                """
                SELECT CASE WHEN
                    C.FinalAssessmentVersionId IS NOT NULL
                    AND EXISTS
                    (
                        SELECT 1 FROM dbo.CourseSkills CS
                        WHERE CS.CourseId = C.CourseId
                    )
                    AND EXISTS
                    (
                        SELECT 1 FROM dbo.CourseLessons CL
                        WHERE CL.CourseId = C.CourseId
                    )
                    AND NOT EXISTS
                    (
                        SELECT 1 FROM dbo.CourseLessons CL
                        WHERE CL.CourseId = C.CourseId
                          AND (CL.SkillId IS NULL OR CL.SkillLevelId IS NULL)
                    )
                    AND NOT EXISTS
                    (
                        SELECT 1
                        FROM dbo.CourseSkills CS
                        CROSS JOIN dbo.SkillLevels StageLevel
                        WHERE CS.CourseId = C.CourseId
                          AND
                          (
                              (C.Difficulty = 'Beginner' AND StageLevel.LevelNumber BETWEEN 0 AND 1)
                              OR (C.Difficulty = 'Intermediate' AND StageLevel.LevelNumber BETWEEN 2 AND 3)
                              OR (C.Difficulty = 'Advanced' AND StageLevel.LevelNumber BETWEEN 4 AND 5)
                          )
                          AND NOT EXISTS
                          (
                              SELECT 1
                              FROM dbo.CourseLessons CL
                              WHERE CL.CourseId = CS.CourseId
                                AND CL.SkillId = CS.SkillId
                                AND CL.SkillLevelId = StageLevel.SkillLevelId
                          )
                    )
                    AND NOT EXISTS
                    (
                        SELECT 1
                        FROM dbo.CourseSkills CS
                        CROSS JOIN dbo.SkillLevels StageLevel
                        WHERE CS.CourseId = C.CourseId
                          AND
                          (
                              (C.Difficulty = 'Beginner' AND StageLevel.LevelNumber BETWEEN 0 AND 1)
                              OR (C.Difficulty = 'Intermediate' AND StageLevel.LevelNumber BETWEEN 2 AND 3)
                              OR (C.Difficulty = 'Advanced' AND StageLevel.LevelNumber BETWEEN 4 AND 5)
                          )
                          AND NOT EXISTS
                          (
                              SELECT 1
                              FROM dbo.Assessments A
                              INNER JOIN dbo.AssessmentVersions AV
                                  ON AV.AssessmentId = A.AssessmentId
                              WHERE A.SkillId = CS.SkillId
                                AND A.AssessmentType = 'Skill'
                                AND A.IsActive = 1
                                AND AV.SkillLevelId = StageLevel.SkillLevelId
                                AND AV.VersionStatus = 'Published'
                                AND EXISTS
                                (
                                    SELECT 1
                                    FROM dbo.AssessmentQuestions Q
                                    WHERE Q.AssessmentVersionId = AV.AssessmentVersionId
                                )
                          )
                    )
                    AND EXISTS
                    (
                        SELECT 1
                        FROM dbo.AssessmentVersions AV
                        INNER JOIN dbo.Assessments A ON A.AssessmentId = AV.AssessmentId
                        WHERE AV.AssessmentVersionId = C.FinalAssessmentVersionId
                          AND AV.VersionStatus = 'Published'
                          AND A.AssessmentType = 'MCQ'
                          AND A.IsActive = 1
                    )
                    THEN 1 ELSE 0 END
                FROM dbo.Courses C
                WHERE C.CourseId = @CourseId;
                """,
                new { CourseId = courseId });

            if (!ready)
                return BadRequest("For every course skill, add lessons and a published skill assessment with questions for both levels in the course difficulty range, then select a published final MCQ.");
        }

        var rows = await connection.ExecuteAsync(
            "UPDATE dbo.Courses SET IsPublished = @Value WHERE CourseId = @CourseId;",
            new { CourseId = courseId, Value = value });

        return rows == 0 ? NotFound("Course not found.") : NoContent();
    }

    [HttpGet("final-assessments")]
    public async Task<IActionResult> GetFinalAssessments()
    {
        using var connection = _connectionFactory.CreateConnection();
        var assessments = await connection.QueryAsync(
            """
            SELECT
                AV.AssessmentVersionId,
                AV.AssessmentName,
                AV.Description,
                AV.DurationMinutes
            FROM dbo.AssessmentVersions AV
            INNER JOIN dbo.Assessments A ON A.AssessmentId = AV.AssessmentId
            WHERE AV.VersionStatus = 'Published'
              AND A.AssessmentType = 'MCQ'
              AND A.IsActive = 1
              AND EXISTS
              (
                  SELECT 1 FROM dbo.AssessmentQuestions Q
                  WHERE Q.AssessmentVersionId = AV.AssessmentVersionId
              )
            ORDER BY AV.AssessmentName;
            """);

        return Ok(assessments);
    }

    [HttpPut("{courseId:int}/final-assessment")]
    public async Task<IActionResult> SetFinalAssessment(
        int courseId,
        [FromBody] FinalAssessmentRequest request)
    {
        using var connection = _connectionFactory.CreateConnection();
        if (request.AssessmentVersionId is null)
        {
            var cleared = await connection.ExecuteAsync(
                """
                UPDATE dbo.Courses
                SET FinalAssessmentVersionId = NULL
                WHERE CourseId = @CourseId;
                """,
                new { CourseId = courseId });

            return cleared == 0 ? NotFound("Course not found.") : NoContent();
        }

        var validAssessment = await connection.ExecuteScalarAsync<bool>(
            """
            SELECT CASE WHEN EXISTS
            (
                SELECT 1
                FROM dbo.AssessmentVersions AV
                INNER JOIN dbo.Assessments A ON A.AssessmentId = AV.AssessmentId
                WHERE AV.AssessmentVersionId = @AssessmentVersionId
                  AND AV.VersionStatus = 'Published'
                  AND A.AssessmentType = 'MCQ'
                  AND A.IsActive = 1
                  AND EXISTS
                  (
                      SELECT 1 FROM dbo.AssessmentQuestions Q
                      WHERE Q.AssessmentVersionId = AV.AssessmentVersionId
                  )
            ) THEN 1 ELSE 0 END;
            """,
            new { request.AssessmentVersionId });

        if (!validAssessment)
            return BadRequest("Choose a published MCQ assessment version containing questions.");

        var rows = await connection.ExecuteAsync(
            """
            UPDATE dbo.Courses
            SET FinalAssessmentVersionId = @AssessmentVersionId
            WHERE CourseId = @CourseId;
            """,
            new { CourseId = courseId, request.AssessmentVersionId });

        return rows == 0 ? NotFound("Course not found.") : NoContent();
    }

    private static bool IsValidLesson(CourseLessonRequest request) =>
        request.SkillId > 0 &&
        request.SkillLevelId > 0 &&
        !string.IsNullOrWhiteSpace(request.LessonTitle) &&
        !string.IsNullOrWhiteSpace(request.LessonContent) &&
        request.DisplayOrder > 0 &&
        (request.EstimatedMinutes is null or > 0);

    private static async Task<bool> IsValidCourseStage(
        System.Data.IDbConnection connection,
        CourseDifficulty course,
        int skillId,
        int skillLevelId)
    {
        var levelRange = course.Difficulty switch
        {
            "Beginner" => (Minimum: 0, Maximum: 1),
            "Intermediate" => (Minimum: 2, Maximum: 3),
            "Advanced" => (Minimum: 4, Maximum: 5),
            _ => (Minimum: -1, Maximum: -1)
        };

        return await connection.ExecuteScalarAsync<bool>(
            """
            SELECT CASE WHEN EXISTS
            (
                SELECT 1
                FROM dbo.CourseSkills CS
                INNER JOIN dbo.SkillLevels SL ON SL.SkillLevelId = @SkillLevelId
                WHERE CS.CourseId = @CourseId
                  AND CS.SkillId = @SkillId
                  AND SL.LevelNumber BETWEEN @Minimum AND @Maximum
            ) THEN 1 ELSE 0 END;
            """,
            new
            {
                course.CourseId,
                SkillId = skillId,
                SkillLevelId = skillLevelId,
                Minimum = levelRange.Minimum,
                Maximum = levelRange.Maximum
            });
    }

    private sealed class CourseDifficulty
    {
        public int CourseId { get; set; }
        public string Difficulty { get; set; } = "";
    }

    public sealed class CourseLessonRequest
    {
        public string LessonTitle { get; set; } = "";
        public string LessonContent { get; set; } = "";
        public int DisplayOrder { get; set; }
        public int? EstimatedMinutes { get; set; }
        public int SkillId { get; set; }
        public int SkillLevelId { get; set; }
    }

    public sealed class FinalAssessmentRequest
    {
        public int? AssessmentVersionId { get; set; }
    }
}
