using System.Security.Claims;
using System.Data;
using Dapper;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SkillMesh.API.Data;

namespace SkillMesh.API.Controllers;

[ApiController]
[Authorize(Roles = "Learner")]
[Route("api/LearnerSkill")]
public sealed class LearnerSelfSkillController : ControllerBase
{
    private readonly DbConnectionFactory _connectionFactory;

    public LearnerSelfSkillController(DbConnectionFactory connectionFactory)
    {
        _connectionFactory = connectionFactory;
    }

    [HttpGet("my-skills")]
    public async Task<IActionResult> GetMySkills()
    {
        var learnerId = GetLearnerId();
        if (learnerId is null) return Unauthorized();

        using var connection = _connectionFactory.CreateConnection();
        var skills = await connection.QueryAsync(
            """
            SELECT
                S.SkillId,
                S.SkillName,
                S.Description,
                JRS.RequiredSkillLevelId,
                RequiredLevel.LevelName AS RequiredLevelName,
                RequiredLevel.LevelNumber AS RequiredLevelNumber,
                LS.SelfReportedSkillLevelId,
                SelfReportedLevel.LevelName AS SelfReportedLevelName,
                CASE WHEN COALESCE(LS.IsSkillVerified, 0) = 1
                     THEN LS.CurrentSkillLevelId END AS CurrentSkillLevelId,
                CASE WHEN COALESCE(LS.IsSkillVerified, 0) = 1
                     THEN CurrentLevel.LevelName END AS CurrentLevelName,
                CAST(CASE WHEN COALESCE(LS.IsSkillVerified, 0) = 1
                          THEN 1 ELSE 0 END AS bit) AS IsSkillVerified
            FROM dbo.Skills S
            LEFT JOIN dbo.LearnerCareerGoals CG ON CG.LearnerId = @LearnerId
            LEFT JOIN dbo.JobRoleSkills JRS
                ON JRS.JobRoleId = CG.JobRoleId AND JRS.SkillId = S.SkillId
            LEFT JOIN dbo.SkillLevels RequiredLevel
                ON RequiredLevel.SkillLevelId = JRS.RequiredSkillLevelId
            LEFT JOIN dbo.LearnerSkills LS
                ON LS.LearnerId = @LearnerId AND LS.SkillId = S.SkillId
            LEFT JOIN dbo.SkillLevels SelfReportedLevel
                ON SelfReportedLevel.SkillLevelId = LS.SelfReportedSkillLevelId
            LEFT JOIN dbo.SkillLevels CurrentLevel
                ON CurrentLevel.SkillLevelId = LS.CurrentSkillLevelId
            WHERE S.IsActive = 1
            ORDER BY S.SkillName;
            """,
            new { LearnerId = learnerId.Value });

        return Ok(skills);
    }

    [HttpGet("levels")]
    public async Task<IActionResult> GetLevels()
    {
        using var connection = _connectionFactory.CreateConnection();
        var levels = await connection.QueryAsync(
            """
            SELECT SkillLevelId, LevelNumber, LevelName, Description
            FROM dbo.SkillLevels
            ORDER BY LevelNumber;
            """);

        return Ok(levels);
    }

    [HttpPut("my-skills")]
    public async Task<IActionResult> SaveSelfReportedSkills(
        [FromBody] List<SelfReportedSkillRequest> requests)
    {
        var learnerId = GetLearnerId();
        if (learnerId is null) return Unauthorized();
        if (requests.Count == 0) return BadRequest("Select a level for at least one skill.");
        if (requests.Any(item => item.SkillId <= 0 || item.SkillLevelId <= 0)
            || requests.Select(item => item.SkillId).Distinct().Count() != requests.Count)
            return BadRequest("The selected skills or levels are invalid.");

        using var connection = _connectionFactory.CreateConnection();
        connection.Open();
        using var transaction = connection.BeginTransaction(IsolationLevel.Serializable);

        var beginnerLevelId = await connection.ExecuteScalarAsync<int?>(
            "SELECT SkillLevelId FROM dbo.SkillLevels WHERE LevelNumber = 0;",
            transaction: transaction);

        if (beginnerLevelId is null)
        {
            transaction.Rollback();
            return StatusCode(500, "The Beginner skill level is not configured.");
        }

        foreach (var request in requests)
        {
            var validChoice = await connection.ExecuteScalarAsync<bool>(
                """
                SELECT CASE WHEN EXISTS
                (
                    SELECT 1 FROM dbo.Skills S
                    CROSS JOIN dbo.SkillLevels SL
                    WHERE S.SkillId = @SkillId
                      AND S.IsActive = 1
                      AND SL.SkillLevelId = @SkillLevelId
                ) THEN 1 ELSE 0 END;
                """,
                new { request.SkillId, request.SkillLevelId },
                transaction);

            if (!validChoice)
            {
                transaction.Rollback();
                return BadRequest("A selected skill or level is unavailable.");
            }

            await connection.ExecuteAsync(
                """
                UPDATE dbo.LearnerSkills
                SET SelfReportedSkillLevelId = @SelfReportedSkillLevelId
                WHERE LearnerId = @LearnerId AND SkillId = @SkillId;

                IF @@ROWCOUNT = 0
                    INSERT INTO dbo.LearnerSkills
                    (
                        LearnerId, SkillId, CurrentSkillLevelId,
                        SelfReportedSkillLevelId, IsSkillVerified
                    )
                    VALUES
                    (
                        @LearnerId, @SkillId, @BeginnerLevelId,
                        @SelfReportedSkillLevelId, 0
                    );
                """,
                new
                {
                    LearnerId = learnerId.Value,
                    request.SkillId,
                    SelfReportedSkillLevelId = request.SkillLevelId,
                    BeginnerLevelId = beginnerLevelId.Value
                },
                transaction);
        }

        transaction.Commit();
        return NoContent();
    }

    private int? GetLearnerId()
    {
        var value = User.FindFirstValue(ClaimTypes.NameIdentifier);
        return int.TryParse(value, out var learnerId) ? learnerId : null;
    }

    public sealed class SelfReportedSkillRequest
    {
        public int SkillId { get; set; }
        public int SkillLevelId { get; set; }
    }
}
