using Dapper;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SkillMesh.API.Data;

namespace SkillMesh.API.Controllers;

[ApiController]
[Authorize(Roles = "Admin,Super Admin")]
[Route("api/AssessmentQuestion")]
public sealed class AssessmentQuestionController : ControllerBase
{
    private readonly DbConnectionFactory _connectionFactory;

    public AssessmentQuestionController(DbConnectionFactory connectionFactory)
    {
        _connectionFactory = connectionFactory;
    }

    [HttpGet("assessment/{assessmentId:int}/version/{versionId:int}")]
    public async Task<IActionResult> GetVersionQuestions(int assessmentId, int versionId)
    {
        using var connection = _connectionFactory.CreateConnection();
        var versionExists = await connection.ExecuteScalarAsync<bool>(
            """
            SELECT CASE WHEN EXISTS
            (
                SELECT 1 FROM dbo.AssessmentVersions
                WHERE AssessmentId = @AssessmentId
                  AND AssessmentVersionId = @VersionId
            ) THEN 1 ELSE 0 END;
            """,
            new { AssessmentId = assessmentId, VersionId = versionId });

        if (!versionExists) return NotFound("Assessment version not found.");

        return Ok(await connection.QueryAsync(
            """
            SELECT
                Q.QuestionId,
                Q.AssessmentId,
                Q.AssessmentVersionId,
                Q.QuestionBankId,
                Q.SkillId,
                S.SkillName,
                Q.QuestionText,
                Q.OptionA,
                Q.OptionB,
                Q.OptionC,
                Q.OptionD,
                Q.CorrectOption
            FROM dbo.AssessmentQuestions Q
            LEFT JOIN dbo.Skills S ON S.SkillId = Q.SkillId
            WHERE Q.AssessmentVersionId = @VersionId
            ORDER BY Q.QuestionId;
            """,
            new { VersionId = versionId }));
    }

    [HttpPost]
    public async Task<IActionResult> Create([FromBody] QuestionRequest request)
    {
        if (!IsValid(request)) return BadRequest("Question text, options A and B, and a valid correct option are required.");

        using var connection = _connectionFactory.CreateConnection();
        var version = await GetVersion(connection, request.AssessmentVersionId);
        if (version is null) return NotFound("Assessment version not found.");
        if (version.VersionStatus != "Draft") return Conflict("Only Draft assessment versions can be edited.");

        var skillId = version.AssessmentType == "Skill"
            ? version.SkillId
            : request.SkillId;

        if (version.AssessmentType == "Skill" && skillId is null)
            return Conflict("The skill assessment has no assigned skill.");

        var questionId = await connection.ExecuteScalarAsync<int>(
            """
            INSERT INTO dbo.AssessmentQuestions
                (AssessmentId, SkillId, QuestionText, OptionA, OptionB,
                 OptionC, OptionD, CorrectOption, AssessmentVersionId,
                 QuestionBankId)
            VALUES
                (@AssessmentId, @SkillId, @QuestionText, @OptionA, @OptionB,
                 @OptionC, @OptionD, @CorrectOption, @VersionId, NULL);
            SELECT CAST(SCOPE_IDENTITY() AS int);
            """,
            new
            {
                AssessmentId = version.AssessmentId,
                SkillId = skillId,
                request.QuestionText,
                request.OptionA,
                request.OptionB,
                request.OptionC,
                request.OptionD,
                request.CorrectOption,
                VersionId = request.AssessmentVersionId
            });

        return Ok(new { questionId });
    }

    [HttpPut("{questionId:int}")]
    public async Task<IActionResult> Update(int questionId, [FromBody] QuestionRequest request)
    {
        if (!IsValid(request)) return BadRequest("Question text, options A and B, and a valid correct option are required.");

        using var connection = _connectionFactory.CreateConnection();
        var question = await connection.QuerySingleOrDefaultAsync<QuestionVersion>(
            """
            SELECT Q.QuestionId, Q.AssessmentVersionId, A.AssessmentType,
                   A.SkillId, AV.VersionStatus
            FROM dbo.AssessmentQuestions Q
            INNER JOIN dbo.Assessments A ON A.AssessmentId = Q.AssessmentId
            INNER JOIN dbo.AssessmentVersions AV
                ON AV.AssessmentVersionId = Q.AssessmentVersionId
            WHERE Q.QuestionId = @QuestionId;
            """,
            new { QuestionId = questionId });

        if (question is null) return NotFound("Question not found.");
        if (question.VersionStatus != "Draft") return Conflict("Only Draft assessment versions can be edited.");

        var skillId = question.AssessmentType == "Skill"
            ? question.SkillId
            : request.SkillId;

        var rows = await connection.ExecuteAsync(
            """
            UPDATE dbo.AssessmentQuestions
            SET SkillId = @SkillId,
                QuestionText = @QuestionText,
                OptionA = @OptionA,
                OptionB = @OptionB,
                OptionC = @OptionC,
                OptionD = @OptionD,
                CorrectOption = @CorrectOption
            WHERE QuestionId = @QuestionId;
            """,
            new
            {
                QuestionId = questionId,
                SkillId = skillId,
                request.QuestionText,
                request.OptionA,
                request.OptionB,
                request.OptionC,
                request.OptionD,
                request.CorrectOption
            });

        return rows == 0 ? NotFound("Question not found.") : NoContent();
    }

    [HttpDelete("{questionId:int}")]
    public async Task<IActionResult> Delete(int questionId)
    {
        using var connection = _connectionFactory.CreateConnection();
        var rows = await connection.ExecuteAsync(
            """
            DELETE Q
            FROM dbo.AssessmentQuestions Q
            INNER JOIN dbo.AssessmentVersions AV
                ON AV.AssessmentVersionId = Q.AssessmentVersionId
            WHERE Q.QuestionId = @QuestionId
              AND AV.VersionStatus = 'Draft';
            """,
            new { QuestionId = questionId });

        return rows == 0
            ? Conflict("Question not found or its version is not a Draft.")
            : NoContent();
    }

    [HttpPost("from-bank")]
    public async Task<IActionResult> AddFromBank([FromBody] AddFromBankRequest request)
    {
        using var connection = _connectionFactory.CreateConnection();
        var version = await GetVersion(connection, request.AssessmentVersionId);
        if (version is null) return NotFound("Assessment version not found.");
        if (version.VersionStatus != "Draft") return Conflict("Questions can only be added to a Draft.");

        var bankQuestion = await connection.QuerySingleOrDefaultAsync<BankQuestion>(
            """
            SELECT QuestionBankId, SkillId, QuestionText, OptionA, OptionB,
                   OptionC, OptionD, CorrectOption, IsActive
            FROM dbo.QuestionBank
            WHERE QuestionBankId = @QuestionBankId;
            """,
            new { request.QuestionBankId });

        if (bankQuestion is null || !bankQuestion.IsActive)
            return NotFound("Active Question Bank question not found.");
        if (version.AssessmentType == "Skill" && bankQuestion.SkillId != version.SkillId)
            return BadRequest("Question must belong to the skill assigned to this assessment.");

        var added = await connection.ExecuteAsync(
            """
            INSERT INTO dbo.AssessmentQuestions
                (AssessmentId, SkillId, QuestionText, OptionA, OptionB,
                 OptionC, OptionD, CorrectOption, AssessmentVersionId,
                 QuestionBankId)
            SELECT
                @AssessmentId,
                CASE WHEN @AssessmentType = 'Skill' THEN @AssessmentSkillId ELSE QB.SkillId END,
                QB.QuestionText, QB.OptionA, QB.OptionB, QB.OptionC,
                QB.OptionD, QB.CorrectOption, @VersionId, QB.QuestionBankId
            FROM dbo.QuestionBank QB
            WHERE QB.QuestionBankId = @QuestionBankId
              AND QB.IsActive = 1
              AND NOT EXISTS
              (
                  SELECT 1 FROM dbo.AssessmentQuestions Existing
                  WHERE Existing.AssessmentVersionId = @VersionId
                    AND Existing.QuestionBankId = QB.QuestionBankId
              );
            """,
            new
            {
                AssessmentId = version.AssessmentId,
                version.AssessmentType,
                AssessmentSkillId = version.SkillId,
                VersionId = request.AssessmentVersionId,
                request.QuestionBankId
            });

        return added == 0
            ? Conflict("This Question Bank item is already in the draft.")
            : Ok(new { message = "Question copied to the draft." });
    }

    private static Task<VersionInfo?> GetVersion(
        System.Data.IDbConnection connection,
        int versionId) =>
        connection.QuerySingleOrDefaultAsync<VersionInfo>(
            """
            SELECT AV.AssessmentVersionId, AV.AssessmentId, AV.VersionStatus,
                   A.AssessmentType, A.SkillId
            FROM dbo.AssessmentVersions AV
            INNER JOIN dbo.Assessments A ON A.AssessmentId = AV.AssessmentId
            WHERE AV.AssessmentVersionId = @VersionId;
            """,
            new { VersionId = versionId });

    private static bool IsValid(QuestionRequest request) =>
        request.AssessmentVersionId > 0 &&
        !string.IsNullOrWhiteSpace(request.QuestionText) &&
        !string.IsNullOrWhiteSpace(request.OptionA) &&
        !string.IsNullOrWhiteSpace(request.OptionB) &&
        request.CorrectOption is "A" or "B" or "C" or "D" &&
        !string.IsNullOrWhiteSpace(request.CorrectOption switch
        {
            "A" => request.OptionA,
            "B" => request.OptionB,
            "C" => request.OptionC,
            "D" => request.OptionD,
            _ => null
        });

    public class QuestionRequest
    {
        public int AssessmentVersionId { get; set; }
        public int? SkillId { get; set; }
        public string QuestionText { get; set; } = "";
        public string OptionA { get; set; } = "";
        public string OptionB { get; set; } = "";
        public string? OptionC { get; set; }
        public string? OptionD { get; set; }
        public string CorrectOption { get; set; } = "";
    }

    public sealed class AddFromBankRequest
    {
        public int AssessmentVersionId { get; set; }
        public int QuestionBankId { get; set; }
    }

    private sealed class VersionInfo
    {
        public int AssessmentVersionId { get; set; }
        public int AssessmentId { get; set; }
        public string VersionStatus { get; set; } = "";
        public string AssessmentType { get; set; } = "";
        public int? SkillId { get; set; }
    }

    private sealed class QuestionVersion
    {
        public int QuestionId { get; set; }
        public int AssessmentVersionId { get; set; }
        public string AssessmentType { get; set; } = "";
        public int? SkillId { get; set; }
        public string VersionStatus { get; set; } = "";
    }

    private sealed class BankQuestion
    {
        public int QuestionBankId { get; set; }
        public int? SkillId { get; set; }
        public string QuestionText { get; set; } = "";
        public string OptionA { get; set; } = "";
        public string OptionB { get; set; } = "";
        public string? OptionC { get; set; }
        public string? OptionD { get; set; }
        public string CorrectOption { get; set; } = "";
        public bool IsActive { get; set; }
    }
}
