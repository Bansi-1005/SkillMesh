using System.Security.Claims;
using Dapper;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SkillMesh.API.Data;

namespace SkillMesh.API.Controllers;

[ApiController]
[Authorize(Roles = "Learner")]
[Route("api/LearnerCareerGoal")]
public sealed class LearnerCareerGoalController : ControllerBase
{
    private readonly DbConnectionFactory _connectionFactory;

    public LearnerCareerGoalController(DbConnectionFactory connectionFactory)
    {
        _connectionFactory = connectionFactory;
    }

    [HttpGet("job-roles")]
    public async Task<IActionResult> GetJobRoles()
    {
        using var connection = _connectionFactory.CreateConnection();
        var roles = await connection.QueryAsync(
            """
            SELECT JobRoleId, JobRoleName, Description, IsActive
            FROM dbo.JobRoles
            WHERE IsActive = 1
            ORDER BY JobRoleName;
            """);

        return Ok(roles);
    }

    [HttpGet]
    public async Task<IActionResult> GetMyGoal()
    {
        var learnerId = GetLearnerId();
        if (learnerId is null) return Unauthorized();

        using var connection = _connectionFactory.CreateConnection();
        var goal = await connection.QuerySingleOrDefaultAsync(
            """
            SELECT
                CG.LearnerId,
                CG.JobRoleId,
                JR.JobRoleName,
                JR.Description,
                CG.CreatedAt
            FROM dbo.LearnerCareerGoals CG
            INNER JOIN dbo.JobRoles JR ON JR.JobRoleId = CG.JobRoleId
            WHERE CG.LearnerId = @LearnerId;
            """,
            new { LearnerId = learnerId.Value });

        return Ok(goal);
    }

    [HttpPut]
    public async Task<IActionResult> SetMyGoal([FromBody] SetCareerGoalRequest request)
    {
        var learnerId = GetLearnerId();
        if (learnerId is null) return Unauthorized();
        if (request.JobRoleId <= 0) return BadRequest("Select a valid career goal.");

        using var connection = _connectionFactory.CreateConnection();
        var roleExists = await connection.ExecuteScalarAsync<bool>(
            "SELECT CASE WHEN EXISTS (SELECT 1 FROM dbo.JobRoles WHERE JobRoleId = @JobRoleId AND IsActive = 1) THEN 1 ELSE 0 END;",
            new { request.JobRoleId });

        if (!roleExists) return NotFound("The selected career goal is unavailable.");

        await connection.ExecuteAsync(
            """
            UPDATE dbo.LearnerCareerGoals
            SET JobRoleId = @JobRoleId, CreatedAt = GETDATE()
            WHERE LearnerId = @LearnerId;

            IF @@ROWCOUNT = 0
                INSERT INTO dbo.LearnerCareerGoals (LearnerId, JobRoleId)
                VALUES (@LearnerId, @JobRoleId);
            """,
            new { LearnerId = learnerId.Value, request.JobRoleId });

        return NoContent();
    }

    private int? GetLearnerId()
    {
        var value = User.FindFirstValue(ClaimTypes.NameIdentifier);
        return int.TryParse(value, out var learnerId) ? learnerId : null;
    }

    public sealed class SetCareerGoalRequest
    {
        public int JobRoleId { get; set; }
    }
}
