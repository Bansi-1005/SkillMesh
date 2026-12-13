using Dapper;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SkillMesh.API.Data;
using SkillMesh.API.DTOs.Assessments;
using SkillMesh.API.Interfaces.IServices;

namespace SkillMesh.API.Controllers;

[ApiController]
[Authorize(Roles = "Admin,Super Admin")]
[Route("api/[controller]")]
public sealed class AssessmentController : ControllerBase
{
    private readonly IAssessmentService _assessmentService;
    private readonly DbConnectionFactory _connectionFactory;

    public AssessmentController(
        IAssessmentService assessmentService,
        DbConnectionFactory connectionFactory)
    {
        _assessmentService = assessmentService;
        _connectionFactory = connectionFactory;
    }

    [HttpGet]
    public async Task<IActionResult> GetAll() =>
        Ok(await _assessmentService.GetAll());

    [HttpGet("{id:int}")]
    public async Task<IActionResult> GetById(int id)
    {
        var result = await _assessmentService.GetById(id);
        return result is null ? NotFound("Assessment not found.") : Ok(result);
    }

    [HttpGet("skills")]
    public async Task<IActionResult> GetSkills()
    {
        using var connection = _connectionFactory.CreateConnection();
        return Ok(await connection.QueryAsync(
            """
            SELECT SkillId, SkillName
            FROM dbo.Skills
            WHERE IsActive = 1
            ORDER BY SkillName;
            """));
    }

    [HttpGet("skill-levels")]
    public async Task<IActionResult> GetSkillLevels()
    {
        using var connection = _connectionFactory.CreateConnection();
        return Ok(await connection.QueryAsync(
            """
            SELECT SkillLevelId, LevelName, LevelNumber
            FROM dbo.SkillLevels
            ORDER BY LevelNumber;
            """));
    }

    [HttpPost]
    public async Task<IActionResult> Create([FromBody] AssessmentCreateDto dto)
    {
        if (string.IsNullOrWhiteSpace(dto.AssessmentName))
            return BadRequest("Assessment name is required.");
        if (dto.AssessmentType is not ("Skill" or "MCQ"))
            return BadRequest("Assessment type must be Skill or MCQ.");
        if (dto.AssessmentType == "Skill" &&
            (dto.SkillId is null or <= 0 || dto.SkillLevelId is null or <= 0))
            return BadRequest("Skill assessments require a skill and certification level.");
        if (dto.AssessmentType == "MCQ" &&
            (dto.SkillId is not null || dto.SkillLevelId is not null))
            return BadRequest("Overall MCQ assessments cannot certify a single skill level.");
        if (dto.MaxAttempts < 1 || dto.RetakeWaitDays < 0)
            return BadRequest("Attempt limits must be positive and retake wait days cannot be negative.");

        var id = await _assessmentService.Create(dto);
        return Ok(new
        {
            message = "Assessment created successfully as Draft.",
            assessmentId = id
        });
    }

    [HttpPut("{id:int}")]
    public async Task<IActionResult> Update(
        int id,
        [FromBody] AssessmentUpdateDto dto)
    {
        if (string.IsNullOrWhiteSpace(dto.AssessmentName))
            return BadRequest("Assessment name is required.");
        if (dto.MaxAttempts < 1 || dto.RetakeWaitDays < 0)
            return BadRequest("Attempt limits must be positive and retake wait days cannot be negative.");

        var updated = await _assessmentService.Update(id, dto);
        return updated
            ? Ok(new { message = "Assessment draft updated successfully." })
            : NotFound("Assessment not found.");
    }

    [HttpPost("{id:int}/draft")]
    public async Task<IActionResult> CreateDraft(int id)
    {
        using var connection = _connectionFactory.CreateConnection();
        connection.Open();
        using var transaction = connection.BeginTransaction();

        var assessment = await connection.QuerySingleOrDefaultAsync<AssessmentRow>(
            """
            SELECT AssessmentId, AssessmentName, Description, AssessmentType,
                   SkillId, DurationMinutes, PassingPercentage
            FROM dbo.Assessments
            WHERE AssessmentId = @Id;
            """,
            new { Id = id },
            transaction);

        if (assessment is null) return NotFound("Assessment not found.");

        var existingDraft = await connection.QuerySingleOrDefaultAsync<VersionRow>(
            """
            SELECT TOP (1) AssessmentVersionId, VersionNumber
            FROM dbo.AssessmentVersions
            WHERE AssessmentId = @Id AND VersionStatus = 'Draft'
            ORDER BY VersionNumber DESC;
            """,
            new { Id = id },
            transaction);

        if (existingDraft is not null)
        {
            transaction.Commit();
            return Ok(new
            {
                assessmentVersionId = existingDraft.AssessmentVersionId,
                versionNumber = existingDraft.VersionNumber,
                versionStatus = "Draft"
            });
        }

        var source = await connection.QuerySingleOrDefaultAsync<VersionRow>(
            """
            SELECT TOP (1)
                AssessmentVersionId, VersionNumber, AssessmentName, Description,
                DurationMinutes, PassingPercentage, MaxAttempts, RetakeWaitDays,
                SkillLevelId
            FROM dbo.AssessmentVersions
            WHERE AssessmentId = @Id AND VersionStatus = 'Published'
            ORDER BY VersionNumber DESC;
            """,
            new { Id = id },
            transaction);

        var nextVersion = await connection.ExecuteScalarAsync<int>(
            """
            SELECT ISNULL(MAX(VersionNumber), 0) + 1
            FROM dbo.AssessmentVersions
            WHERE AssessmentId = @Id;
            """,
            new { Id = id },
            transaction);

        var newVersionId = await connection.ExecuteScalarAsync<int>(
            """
            INSERT INTO dbo.AssessmentVersions
                (AssessmentId, VersionNumber, AssessmentName, Description,
                 DurationMinutes, PassingPercentage, MaxAttempts,
                 RetakeWaitDays, SkillLevelId, VersionStatus)
            VALUES
                (@AssessmentId, @VersionNumber, @AssessmentName, @Description,
                 @DurationMinutes, @PassingPercentage, @MaxAttempts,
                 @RetakeWaitDays, @SkillLevelId, 'Draft');
            SELECT CAST(SCOPE_IDENTITY() AS int);
            """,
            new
            {
                AssessmentId = id,
                VersionNumber = nextVersion,
                AssessmentName = source?.AssessmentName ?? assessment.AssessmentName,
                Description = source?.Description ?? assessment.Description,
                DurationMinutes = source?.DurationMinutes ?? assessment.DurationMinutes,
                PassingPercentage = source?.PassingPercentage ?? assessment.PassingPercentage,
                MaxAttempts = source?.MaxAttempts ?? 3,
                RetakeWaitDays = source?.RetakeWaitDays ?? 7,
                SkillLevelId = source?.SkillLevelId
            },
            transaction);

        if (source is not null)
        {
            await connection.ExecuteAsync(
                """
                INSERT INTO dbo.AssessmentQuestions
                    (AssessmentId, SkillId, QuestionText, OptionA, OptionB,
                     OptionC, OptionD, CorrectOption, AssessmentVersionId,
                     QuestionBankId)
                SELECT AssessmentId, SkillId, QuestionText, OptionA, OptionB,
                       OptionC, OptionD, CorrectOption, @NewVersionId,
                       QuestionBankId
                FROM dbo.AssessmentQuestions
                WHERE AssessmentVersionId = @SourceVersionId;
                """,
                new
                {
                    NewVersionId = newVersionId,
                    SourceVersionId = source.AssessmentVersionId
                },
                transaction);
        }

        transaction.Commit();
        return Ok(new
        {
            assessmentVersionId = newVersionId,
            versionNumber = nextVersion,
            versionStatus = "Draft"
        });
    }

    [HttpDelete("{id:int}/draft")]
    public async Task<IActionResult> DeleteDraft(int id)
    {
        using var connection = _connectionFactory.CreateConnection();
        connection.Open();
        using var transaction = connection.BeginTransaction();

        var versionId = await connection.ExecuteScalarAsync<int?>(
            """
            SELECT TOP (1) AssessmentVersionId
            FROM dbo.AssessmentVersions
            WHERE AssessmentId = @Id AND VersionStatus = 'Draft'
            ORDER BY VersionNumber DESC;
            """,
            new { Id = id },
            transaction);

        if (versionId is null) return NotFound("Draft version not found.");

        var hasAttempts = await connection.ExecuteScalarAsync<bool>(
            """
            SELECT CASE WHEN EXISTS
            (
                SELECT 1 FROM dbo.AssessmentAttempts
                WHERE AssessmentVersionId = @VersionId
            ) THEN 1 ELSE 0 END;
            """,
            new { VersionId = versionId.Value },
            transaction);

        if (hasAttempts)
        {
            transaction.Rollback();
            return Conflict("This draft has assessment attempts and cannot be deleted.");
        }

        await connection.ExecuteAsync(
            "DELETE FROM dbo.AssessmentQuestions WHERE AssessmentVersionId = @VersionId;",
            new { VersionId = versionId.Value },
            transaction);
        await connection.ExecuteAsync(
            "DELETE FROM dbo.AssessmentVersions WHERE AssessmentVersionId = @VersionId;",
            new { VersionId = versionId.Value },
            transaction);

        transaction.Commit();
        return Ok(new { message = "Draft version discarded." });
    }

    [HttpPost("{id:int}/publish")]
    public async Task<IActionResult> Publish(int id)
    {
        using var connection = _connectionFactory.CreateConnection();
        connection.Open();
        using var transaction = connection.BeginTransaction();

        var assessment = await connection.QuerySingleOrDefaultAsync<AssessmentRow>(
            """
            SELECT AssessmentId, AssessmentType, SkillId
            FROM dbo.Assessments
            WHERE AssessmentId = @Id;
            """,
            new { Id = id },
            transaction);

        if (assessment is null) return NotFound("Assessment not found.");

        var draft = await connection.QuerySingleOrDefaultAsync<VersionRow>(
            """
            SELECT TOP (1)
                AssessmentVersionId, VersionNumber, SkillLevelId
            FROM dbo.AssessmentVersions
            WHERE AssessmentId = @Id AND VersionStatus = 'Draft'
            ORDER BY VersionNumber DESC;
            """,
            new { Id = id },
            transaction);

        if (draft is null) return Conflict("Create a draft version before publishing.");

        var questionCount = await connection.ExecuteScalarAsync<int>(
            "SELECT COUNT(*) FROM dbo.AssessmentQuestions WHERE AssessmentVersionId = @VersionId;",
            new { VersionId = draft.AssessmentVersionId },
            transaction);

        if (questionCount == 0) return BadRequest("Add at least one question before publishing.");

        if (assessment.AssessmentType == "Skill")
        {
            if (assessment.SkillId is null || draft.SkillLevelId is null)
                return BadRequest("Skill assessments require a skill and a skill level.");

            var invalidQuestionCount = await connection.ExecuteScalarAsync<int>(
                """
                SELECT COUNT(*)
                FROM dbo.AssessmentQuestions
                WHERE AssessmentVersionId = @VersionId
                  AND (SkillId IS NULL OR SkillId <> @SkillId);
                """,
                new
                {
                    VersionId = draft.AssessmentVersionId,
                    assessment.SkillId
                },
                transaction);

            if (invalidQuestionCount > 0)
                return BadRequest("Every question in a skill assessment must match its assigned skill.");
        }

        await connection.ExecuteAsync(
            """
            UPDATE dbo.AssessmentVersions
            SET VersionStatus = 'Archived'
            WHERE AssessmentId = @Id AND VersionStatus = 'Published';

            UPDATE dbo.AssessmentVersions
            SET VersionStatus = 'Published'
            WHERE AssessmentVersionId = @VersionId
              AND VersionStatus = 'Draft';
            """,
            new { Id = id, VersionId = draft.AssessmentVersionId },
            transaction);

        transaction.Commit();
        return Ok(new
        {
            message = "Assessment version published.",
            assessmentVersionId = draft.AssessmentVersionId,
            versionNumber = draft.VersionNumber
        });
    }

    [HttpPatch("{id:int}/status")]
    public async Task<IActionResult> SetStatus(int id, [FromBody] AssessmentStatusRequest request)
    {
        using var connection = _connectionFactory.CreateConnection();
        var rows = await connection.ExecuteAsync(
            "UPDATE dbo.Assessments SET IsActive = @IsActive WHERE AssessmentId = @Id;",
            new { Id = id, request.IsActive });
        return rows == 0 ? NotFound("Assessment not found.") : NoContent();
    }

    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id)
    {
        var deleted = await _assessmentService.Delete(id);
        return deleted ? NoContent() : NotFound("Assessment not found.");
    }

    private sealed class AssessmentRow
    {
        public int AssessmentId { get; set; }
        public string AssessmentName { get; set; } = "";
        public string? Description { get; set; }
        public string AssessmentType { get; set; } = "";
        public int? SkillId { get; set; }
        public int? DurationMinutes { get; set; }
        public decimal? PassingPercentage { get; set; }
    }

    private sealed class VersionRow
    {
        public int AssessmentVersionId { get; set; }
        public int VersionNumber { get; set; }
        public string? AssessmentName { get; set; }
        public string? Description { get; set; }
        public int? DurationMinutes { get; set; }
        public decimal? PassingPercentage { get; set; }
        public int? MaxAttempts { get; set; }
        public int? RetakeWaitDays { get; set; }
        public int? SkillLevelId { get; set; }
    }

    public sealed class AssessmentStatusRequest
    {
        public bool IsActive { get; set; }
    }
}
