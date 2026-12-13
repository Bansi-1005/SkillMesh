namespace SkillMesh.API.Models
{
    public class Assessment
    {
        public int AssessmentId { get; set; }

        public string AssessmentName { get; set; }

        public string? Description { get; set; }

        public string AssessmentType { get; set; }

        public int? SkillId { get; set; }

        public string? SkillName { get; set; }

        public int? SkillLevelId { get; set; }

        public string? SkillLevelName { get; set; }

        public int? AssessmentVersionId { get; set; }

        public int? VersionNumber { get; set; }

        public int? PublishedVersionNumber { get; set; }

        public string? VersionStatus { get; set; }

        public int? DurationMinutes { get; set; }

        public decimal? PassingPercentage { get; set; }

        public int MaxAttempts { get; set; } = 3;

        public int RetakeWaitDays { get; set; } = 7;

        public bool IsActive { get; set; }

        public DateTime CreatedAt { get; set; }
    }
}
