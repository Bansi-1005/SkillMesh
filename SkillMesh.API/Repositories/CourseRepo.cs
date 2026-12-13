using Dapper;
using SkillMesh.API.Data;
using SkillMesh.API.Interfaces.IRepos;
using SkillMesh.API.Models;

namespace SkillMesh.API.Repositories
{
    public class CourseRepo : ICourseRepo
    {
        private readonly DbConnectionFactory _connectionFactory;

        public CourseRepo(DbConnectionFactory connectionFactory)
        {
            _connectionFactory = connectionFactory;
        }

        public async Task<IEnumerable<Course>> GetAll()
        {
            try
            {
                using var connection = _connectionFactory.CreateConnection();

                string query = @"
                    SELECT
                        CourseId,
                        CreatedByUserId,
                        CourseName,
                        Description,
                        Difficulty,
                        DurationHours,
                        IsPublished,
                        CreatedAt,
                        FinalAssessmentVersionId
                    FROM Courses
                    ORDER BY CourseId DESC";

                var courses = (await connection.QueryAsync<Course>(query)).ToList();
                await LoadCourseSkills(connection, courses);
                return courses;
            }
            catch (Exception)
            {
                throw;
            }
        }

        public async Task<Course?> GetById(int id)
        {
            try
            {
                using var connection = _connectionFactory.CreateConnection();

                string query = @"
                    SELECT
                        CourseId,
                        CreatedByUserId,
                        CourseName,
                        Description,
                        Difficulty,
                        DurationHours,
                        IsPublished,
                        CreatedAt,
                        FinalAssessmentVersionId
                    FROM Courses
                    WHERE CourseId = @Id";

                var course = await connection.QueryFirstOrDefaultAsync<Course>(
                    query,
                    new { Id = id }
                );
                if (course is not null)
                {
                    await LoadCourseSkills(connection, [course]);
                }

                return course;
            }
            catch (Exception)
            {
                throw;
            }
        }

        public async Task<int> Create(Course course)
        {
            try
            {
                using var connection = _connectionFactory.CreateConnection();

                connection.Open();
                using var transaction = connection.BeginTransaction();

                string query = @"
                    INSERT INTO Courses
                    (
                        CreatedByUserId,
                        CourseName,
                        Description,
                        Difficulty,
                        DurationHours
                    )
                    VALUES
                    (
                        @CreatedByUserId,
                        @CourseName,
                        @Description,
                        @Difficulty,
                        @DurationHours
                    );

                    SELECT CAST(SCOPE_IDENTITY() AS INT);";

                int courseId = await connection.ExecuteScalarAsync<int>(
                    query,
                    course,
                    transaction
                );
                await ReplaceCourseSkills(
                    connection,
                    transaction,
                    courseId,
                    course.SkillIds);
                transaction.Commit();
                return courseId;
            }
            catch (Exception)
            {
                throw;
            }
        }

        public async Task<bool> Update(int id, Course course)
        {
            try
            {
                using var connection = _connectionFactory.CreateConnection();

                connection.Open();
                using var transaction = connection.BeginTransaction();

                string query = @"
                    UPDATE Courses
                    SET
                        CourseName = @CourseName,
                        Description = @Description,
                        Difficulty = @Difficulty,
                        DurationHours = @DurationHours,
                        IsPublished = @IsPublished
                    WHERE CourseId = @Id";

                int rowsAffected = await connection.ExecuteAsync(
                    query,
                    new
                    {
                        Id = id,
                        course.CourseName,
                        course.Description,
                        course.Difficulty,
                        course.DurationHours,
                        course.IsPublished
                    },
                    transaction
                );

                if (rowsAffected > 0)
                {
                    await ReplaceCourseSkills(
                        connection,
                        transaction,
                        id,
                        course.SkillIds);
                }

                transaction.Commit();
                return rowsAffected > 0;
            }
            catch (Exception)
            {
                throw;
            }
        }

        public async Task<bool> Delete(int id)
        {
            try
            {
                using var connection = _connectionFactory.CreateConnection();

                string query = @"
                    DELETE FROM Courses
                    WHERE CourseId = @Id";

                int rowsAffected = await connection.ExecuteAsync(
                    query,
                    new { Id = id }
                );

                return rowsAffected > 0;
            }
            catch (Exception)
            {
                throw;
            }
        }

        private static async Task LoadCourseSkills(
                System.Data.IDbConnection connection,
                List<Course> courses)
        {
                if (courses.Count == 0) return;

                var skills = await connection.QueryAsync<CourseSkillRow>(
                    """
                    SELECT CS.CourseId, CS.SkillId, S.SkillName
                    FROM dbo.CourseSkills CS
                    INNER JOIN dbo.Skills S ON S.SkillId = CS.SkillId
                    WHERE CS.CourseId IN @CourseIds
                    ORDER BY S.SkillName;
                    """,
                    new { CourseIds = courses.Select(course => course.CourseId).ToArray() });

                var skillsByCourse = skills
                    .GroupBy(skill => skill.CourseId)
                    .ToDictionary(
                        group => group.Key,
                        group => group.Select(skill => new CourseSkillSummary
                        {
                            SkillId = skill.SkillId,
                            SkillName = skill.SkillName
                        }).ToList());

                foreach (var course in courses)
                {
                    course.Skills = skillsByCourse.GetValueOrDefault(course.CourseId, []);
                    course.SkillIds = course.Skills.Select(skill => skill.SkillId).ToList();
                }
        }

        private static async Task ReplaceCourseSkills(
                System.Data.IDbConnection connection,
                System.Data.IDbTransaction transaction,
                int courseId,
                IEnumerable<int> skillIds)
        {
                await connection.ExecuteAsync(
                    "DELETE FROM dbo.CourseSkills WHERE CourseId = @CourseId;",
                    new { CourseId = courseId },
                    transaction);

                foreach (var skillId in skillIds.Distinct())
                {
                    await connection.ExecuteAsync(
                        """
                        INSERT INTO dbo.CourseSkills (CourseId, SkillId, IsPrimary)
                        VALUES (@CourseId, @SkillId, 0);
                        """,
                        new { CourseId = courseId, SkillId = skillId },
                        transaction);
                }
        }

        private sealed class CourseSkillRow
        {
            public int CourseId { get; set; }
            public int SkillId { get; set; }
            public string SkillName { get; set; } = "";
        }
    }
}
