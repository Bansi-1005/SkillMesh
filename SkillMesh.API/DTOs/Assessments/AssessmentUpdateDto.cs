namespace SkillMesh.API.DTOs.Assessments
{
    public class AssessmentUpdateDto
    {
        public string AssessmentName { get; set; }

        public string? Description { get; set; }

        public string AssessmentType { get; set; }

        public int? SkillLevelId { get; set; }

        public int? DurationMinutes { get; set; }

        public decimal? PassingPercentage { get; set; }

        public int MaxAttempts { get; set; } = 3;

        public int RetakeWaitDays { get; set; } = 7;

        public bool IsActive { get; set; }
    }
}
