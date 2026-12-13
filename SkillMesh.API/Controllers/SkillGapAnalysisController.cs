using System.Security.Claims;
using Dapper;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SkillMesh.API.Data;

namespace SkillMesh.API.Controllers;

[ApiController]
[Authorize(Roles = "Learner")]
[Route("api/SkillGapAnalysis")]
public sealed class SkillGapAnalysisController : ControllerBase
{
    private readonly DbConnectionFactory _connectionFactory;

    public SkillGapAnalysisController(DbConnectionFactory connectionFactory)
    {
        _connectionFactory = connectionFactory;
    }

    [HttpGet("my-gap")]
    public async Task<IActionResult> GetMyGap()
    {
        var learnerId = GetLearnerId();
        if (learnerId is null) return Unauthorized();

        using var connection = _connectionFactory.CreateConnection();

        var goal = await connection.QuerySingleOrDefaultAsync(
            """
            SELECT CG.JobRoleId, JR.JobRoleName
            FROM dbo.LearnerCareerGoals CG
            INNER JOIN dbo.JobRoles JR ON JR.JobRoleId = CG.JobRoleId
            WHERE CG.LearnerId = @LearnerId AND JR.IsActive = 1;
            """,
            new { LearnerId = learnerId.Value });

        if (goal is null)
        {
            return Ok(new
            {
                hasCareerGoal = false,
                jobRoleId = (int?)null,
                jobRoleName = (string?)null,
                skills = Array.Empty<object>()
            });
        }

        var skills = await connection.QueryAsync(
            """
            SELECT
                S.SkillId,
                S.SkillName,
                S.Description,
                JRS.IsMandatory,
                RequiredLevel.LevelName AS RequiredLevelName,
                RequiredLevel.LevelNumber AS RequiredLevelNumber,
                CASE WHEN COALESCE(LS.IsSkillVerified, 0) = 1
                     THEN CurrentLevel.LevelName END AS CurrentLevelName,
                CASE WHEN COALESCE(LS.IsSkillVerified, 0) = 1
                     THEN CurrentLevel.LevelNumber END AS CurrentLevelNumber,
                CAST(CASE WHEN COALESCE(LS.IsSkillVerified, 0) = 1
                          THEN 1 ELSE 0 END AS bit) AS IsSkillVerified
            FROM dbo.JobRoleSkills JRS
            INNER JOIN dbo.Skills S ON S.SkillId = JRS.SkillId
            INNER JOIN dbo.SkillLevels RequiredLevel
                ON RequiredLevel.SkillLevelId = JRS.RequiredSkillLevelId
            LEFT JOIN dbo.LearnerSkills LS
                ON LS.LearnerId = @LearnerId AND LS.SkillId = S.SkillId
            LEFT JOIN dbo.SkillLevels CurrentLevel
                ON CurrentLevel.SkillLevelId = LS.CurrentSkillLevelId
            WHERE JRS.JobRoleId = @JobRoleId AND S.IsActive = 1
            ORDER BY JRS.IsMandatory DESC, S.SkillName;
            """,
            new
            {
                LearnerId = learnerId.Value,
                JobRoleId = (int)goal.JobRoleId
            });

        return Ok(new
        {
            hasCareerGoal = true,
            jobRoleId = (int)goal.JobRoleId,
            jobRoleName = (string)goal.JobRoleName,
            skills
        });
    }

    private int? GetLearnerId()
    {
        var value = User.FindFirstValue(ClaimTypes.NameIdentifier);
        return int.TryParse(value, out var learnerId) ? learnerId : null;
    }
}
