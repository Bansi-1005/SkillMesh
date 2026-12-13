using Dapper;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SkillMesh.API.Data;

namespace SkillMesh.API.Controllers;

[ApiController]
[Authorize(Roles = "Admin,Super Admin")]
[Route("api/QuestionBank")]
public sealed class QuestionBankController : ControllerBase
{
    private readonly DbConnectionFactory _connectionFactory;

    public QuestionBankController(DbConnectionFactory connectionFactory)
    {
        _connectionFactory = connectionFactory;
    }

    [HttpGet]
    public async Task<IActionResult> GetAll()
    {
        using var connection = _connectionFactory.CreateConnection();
        return Ok(await connection.QueryAsync(
            """
            SELECT QB.QuestionBankId, QB.SkillId, S.SkillName,
                   QB.QuestionText, QB.OptionA, QB.OptionB, QB.OptionC,
                   QB.OptionD, QB.CorrectOption, QB.DifficultyLevel,
                   QB.IsActive, QB.CreatedAt
            FROM dbo.QuestionBank QB
            LEFT JOIN dbo.Skills S ON S.SkillId = QB.SkillId
            ORDER BY QB.CreatedAt DESC, QB.QuestionBankId DESC;
            """));
    }

    [HttpPost]
    public async Task<IActionResult> Create([FromBody] QuestionBankRequest request)
    {
        if (!IsValid(request)) return BadRequest("Provide question text, options A and B, and a valid correct option.");

        using var connection = _connectionFactory.CreateConnection();
        var id = await connection.ExecuteScalarAsync<int>(
            """
            INSERT INTO dbo.QuestionBank
                (SkillId, QuestionText, OptionA, OptionB, OptionC, OptionD,
                 CorrectOption, DifficultyLevel, IsActive)
            VALUES
                (@SkillId, @QuestionText, @OptionA, @OptionB, @OptionC, @OptionD,
                 @CorrectOption, @DifficultyLevel, 1);
            SELECT CAST(SCOPE_IDENTITY() AS int);
            """,
            request);

        return Ok(new { questionBankId = id });
    }

    [HttpPut("{id:int}")]
    public async Task<IActionResult> Update(int id, [FromBody] QuestionBankRequest request)
    {
        if (!IsValid(request)) return BadRequest("Provide question text, options A and B, and a valid correct option.");

        using var connection = _connectionFactory.CreateConnection();
        var rows = await connection.ExecuteAsync(
            """
            UPDATE dbo.QuestionBank
            SET SkillId = @SkillId,
                QuestionText = @QuestionText,
                OptionA = @OptionA,
                OptionB = @OptionB,
                OptionC = @OptionC,
                OptionD = @OptionD,
                CorrectOption = @CorrectOption,
                DifficultyLevel = @DifficultyLevel
            WHERE QuestionBankId = @Id;
            """,
            new
            {
                Id = id,
                request.SkillId,
                request.QuestionText,
                request.OptionA,
                request.OptionB,
                request.OptionC,
                request.OptionD,
                request.CorrectOption,
                request.DifficultyLevel
            });

        return rows == 0 ? NotFound("Question Bank item not found.") : NoContent();
    }

    [HttpPatch("{id:int}/status")]
    public async Task<IActionResult> SetStatus(int id, [FromBody] QuestionBankStatusRequest request)
    {
        using var connection = _connectionFactory.CreateConnection();
        var rows = await connection.ExecuteAsync(
            "UPDATE dbo.QuestionBank SET IsActive = @IsActive WHERE QuestionBankId = @Id;",
            new { Id = id, request.IsActive });
        return rows == 0 ? NotFound("Question Bank item not found.") : NoContent();
    }

    private static bool IsValid(QuestionBankRequest request) =>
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
        }) &&
        request.DifficultyLevel is "Beginner" or "Basic" or "Intermediate" or
            "Advanced" or "Expert" or "Master";

    public sealed class QuestionBankRequest
    {
        public int? SkillId { get; set; }
        public string QuestionText { get; set; } = "";
        public string OptionA { get; set; } = "";
        public string OptionB { get; set; } = "";
        public string? OptionC { get; set; }
        public string? OptionD { get; set; }
        public string CorrectOption { get; set; } = "";
        public string DifficultyLevel { get; set; } = "";
    }

    public sealed class QuestionBankStatusRequest
    {
        public bool IsActive { get; set; }
    }
}
