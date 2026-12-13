using Dapper;
using SkillMesh.API.Data;
using SkillMesh.API.Interfaces.IRepos;
using SkillMesh.API.Models;

namespace SkillMesh.API.Repositories
{
    public class AssessmentRepo : IAssessmentRepo
    {
        private readonly DbConnectionFactory _connectionFactory;

        public AssessmentRepo(DbConnectionFactory connectionFactory)
        {
            _connectionFactory = connectionFactory;
        }

        public async Task<IEnumerable<Assessment>> GetAll()
        {
            using var connection = _connectionFactory.CreateConnection();
            return await connection.QueryAsync<Assessment>(AssessmentSelect + """
                ORDER BY A.AssessmentId DESC;
                """);
        }

        public async Task<Assessment?> GetById(int id)
        {
            using var connection = _connectionFactory.CreateConnection();
            return await connection.QueryFirstOrDefaultAsync<Assessment>(
                AssessmentSelect + " WHERE A.AssessmentId = @Id;",
                new { Id = id });
        }

        public async Task<int> Create(Assessment assessment)
        {
            using var connection = _connectionFactory.CreateConnection();
            connection.Open();
            using var transaction = connection.BeginTransaction();

            var assessmentId = await connection.ExecuteScalarAsync<int>(
                """
                INSERT INTO dbo.Assessments
                    (AssessmentName, Description, AssessmentType, SkillId,
                     DurationMinutes, PassingPercentage, IsActive)
                VALUES
                    (@AssessmentName, @Description, @AssessmentType, @SkillId,
                     @DurationMinutes, @PassingPercentage, 1);
                SELECT CAST(SCOPE_IDENTITY() AS int);
                """,
                assessment,
                transaction);

            await connection.ExecuteAsync(
                """
                INSERT INTO dbo.AssessmentVersions
                    (AssessmentId, VersionNumber, AssessmentName, Description,
                     DurationMinutes, PassingPercentage, MaxAttempts,
                     RetakeWaitDays, SkillLevelId, VersionStatus)
                VALUES
                    (@AssessmentId, 1, @AssessmentName, @Description,
                     @DurationMinutes, @PassingPercentage, @MaxAttempts,
                     @RetakeWaitDays, @SkillLevelId, 'Draft');
                """,
                new
                {
                    AssessmentId = assessmentId,
                    assessment.AssessmentName,
                    assessment.Description,
                    assessment.DurationMinutes,
                    assessment.PassingPercentage,
                    assessment.MaxAttempts,
                    assessment.RetakeWaitDays,
                    assessment.SkillLevelId
                },
                transaction);

            transaction.Commit();
            return assessmentId;
        }

        public async Task<bool> Update(int id, Assessment assessment)
        {
            using var connection = _connectionFactory.CreateConnection();
            connection.Open();
            using var transaction = connection.BeginTransaction();

            var exists = await connection.ExecuteScalarAsync<bool>(
                "SELECT CASE WHEN EXISTS (SELECT 1 FROM dbo.Assessments WHERE AssessmentId = @Id) THEN 1 ELSE 0 END;",
                new { Id = id },
                transaction);

            if (!exists)
            {
                transaction.Rollback();
                return false;
            }

            var draftVersionId = await GetOrCreateDraft(
                connection,
                transaction,
                id,
                assessment);

            await connection.ExecuteAsync(
                """
                UPDATE dbo.AssessmentVersions
                SET AssessmentName = @AssessmentName,
                    Description = @Description,
                    DurationMinutes = @DurationMinutes,
                    PassingPercentage = @PassingPercentage,
                    MaxAttempts = @MaxAttempts,
                    RetakeWaitDays = @RetakeWaitDays,
                    SkillLevelId = @SkillLevelId
                WHERE AssessmentVersionId = @VersionId
                  AND VersionStatus = 'Draft';

                UPDATE dbo.Assessments
                SET AssessmentName = @AssessmentName,
                    Description = @Description,
                    DurationMinutes = @DurationMinutes,
                    PassingPercentage = @PassingPercentage
                WHERE AssessmentId = @Id;
                """,
                new
                {
                    Id = id,
                    VersionId = draftVersionId,
                    assessment.AssessmentName,
                    assessment.Description,
                    assessment.DurationMinutes,
                    assessment.PassingPercentage,
                    assessment.MaxAttempts,
                    assessment.RetakeWaitDays,
                    assessment.SkillLevelId
                },
                transaction);

            transaction.Commit();
            return true;
        }

        public async Task<bool> Delete(int id)
        {
            using var connection = _connectionFactory.CreateConnection();
            var rows = await connection.ExecuteAsync(
                "DELETE FROM dbo.Assessments WHERE AssessmentId = @Id;",
                new { Id = id });
            return rows > 0;
        }

        private static async Task<int> GetOrCreateDraft(
            System.Data.IDbConnection connection,
            System.Data.IDbTransaction transaction,
            int assessmentId,
            Assessment assessment)
        {
            var existingDraftId = await connection.ExecuteScalarAsync<int?>(
                """
                SELECT TOP (1) AssessmentVersionId
                FROM dbo.AssessmentVersions
                WHERE AssessmentId = @AssessmentId AND VersionStatus = 'Draft'
                ORDER BY VersionNumber DESC;
                """,
                new { AssessmentId = assessmentId },
                transaction);

            if (existingDraftId is not null) return existingDraftId.Value;

            var published = await connection.QueryFirstOrDefaultAsync<PublishedVersion>(
                """
                SELECT TOP (1)
                    AssessmentVersionId, VersionNumber, AssessmentName, Description,
                    DurationMinutes, PassingPercentage, MaxAttempts, RetakeWaitDays,
                    SkillLevelId
                FROM dbo.AssessmentVersions
                WHERE AssessmentId = @AssessmentId AND VersionStatus = 'Published'
                ORDER BY VersionNumber DESC;
                """,
                new { AssessmentId = assessmentId },
                transaction);

            var nextVersionNumber = await connection.ExecuteScalarAsync<int>(
                """
                SELECT ISNULL(MAX(VersionNumber), 0) + 1
                FROM dbo.AssessmentVersions
                WHERE AssessmentId = @AssessmentId;
                """,
                new { AssessmentId = assessmentId },
                transaction);

            var versionId = await connection.ExecuteScalarAsync<int>(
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
                    AssessmentId = assessmentId,
                    VersionNumber = nextVersionNumber,
                    AssessmentName = published?.AssessmentName ?? assessment.AssessmentName,
                    Description = published?.Description ?? assessment.Description,
                    DurationMinutes = published?.DurationMinutes ?? assessment.DurationMinutes,
                    PassingPercentage = published?.PassingPercentage ?? assessment.PassingPercentage,
                    MaxAttempts = published?.MaxAttempts ?? assessment.MaxAttempts,
                    RetakeWaitDays = published?.RetakeWaitDays ?? assessment.RetakeWaitDays,
                    SkillLevelId = published?.SkillLevelId ?? assessment.SkillLevelId
                },
                transaction);

            if (published is not null)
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
                    WHERE AssessmentVersionId = @PublishedVersionId;
                    """,
                    new
                    {
                        NewVersionId = versionId,
                        PublishedVersionId = published.AssessmentVersionId
                    },
                    transaction);
            }

            return versionId;
        }

        private const string AssessmentSelect = """
            SELECT
                A.AssessmentId,
                COALESCE(CurrentVersion.AssessmentName, A.AssessmentName) AS AssessmentName,
                COALESCE(CurrentVersion.Description, A.Description) AS Description,
                A.AssessmentType,
                A.SkillId,
                S.SkillName,
                CurrentVersion.SkillLevelId,
                SL.LevelName AS SkillLevelName,
                CurrentVersion.AssessmentVersionId,
                CurrentVersion.VersionNumber,
                PublishedVersion.VersionNumber AS PublishedVersionNumber,
                CurrentVersion.VersionStatus,
                COALESCE(CurrentVersion.DurationMinutes, A.DurationMinutes) AS DurationMinutes,
                COALESCE(CurrentVersion.PassingPercentage, A.PassingPercentage) AS PassingPercentage,
                ISNULL(CurrentVersion.MaxAttempts, 3) AS MaxAttempts,
                ISNULL(CurrentVersion.RetakeWaitDays, 7) AS RetakeWaitDays,
                A.IsActive,
                A.CreatedAt
            FROM dbo.Assessments A
            LEFT JOIN dbo.Skills S ON S.SkillId = A.SkillId
            OUTER APPLY
            (
                SELECT TOP (1) AV.*
                FROM dbo.AssessmentVersions AV
                WHERE AV.AssessmentId = A.AssessmentId
                  AND AV.VersionStatus IN ('Draft', 'Published')
                ORDER BY CASE WHEN AV.VersionStatus = 'Draft' THEN 0 ELSE 1 END,
                         AV.VersionNumber DESC
            ) CurrentVersion
            OUTER APPLY
            (
                SELECT TOP (1) AV.VersionNumber
                FROM dbo.AssessmentVersions AV
                WHERE AV.AssessmentId = A.AssessmentId
                  AND AV.VersionStatus = 'Published'
                ORDER BY AV.VersionNumber DESC
            ) PublishedVersion
            LEFT JOIN dbo.SkillLevels SL
                ON SL.SkillLevelId = CurrentVersion.SkillLevelId
            """;

        private sealed class PublishedVersion
        {
            public int AssessmentVersionId { get; set; }
            public string? AssessmentName { get; set; }
            public string? Description { get; set; }
            public int? DurationMinutes { get; set; }
            public decimal? PassingPercentage { get; set; }
            public int? MaxAttempts { get; set; }
            public int? RetakeWaitDays { get; set; }
            public int? SkillLevelId { get; set; }
        }
    }
}
