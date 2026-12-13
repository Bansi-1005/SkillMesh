USE SkillMeshDB;
GO

-- Creates QuestionBank and CourseLessonCompletions when missing.
-- Adds stage, completion, final-exam, and attempt-course links to existing tables.
SET XACT_ABORT ON;
GO

IF OBJECT_ID('dbo.Skills', 'U') IS NULL
    THROW 52000, 'Skills must exist before applying this migration.', 1;

IF OBJECT_ID('dbo.SkillLevels', 'U') IS NULL
    THROW 52005, 'SkillLevels must exist before applying this migration.', 1;

IF OBJECT_ID('dbo.CourseLessons', 'U') IS NULL
    THROW 52001, 'CourseLessons must exist before applying this migration.', 1;

IF OBJECT_ID('dbo.CourseSkills', 'U') IS NULL
    THROW 52002, 'CourseSkills must exist before applying this migration.', 1;

IF OBJECT_ID('dbo.AssessmentVersions', 'U') IS NULL
    THROW 52003, 'AssessmentVersions must exist before applying this migration.', 1;
GO

IF OBJECT_ID('dbo.AssessmentQuestions', 'U') IS NULL
    THROW 52004, 'AssessmentQuestions must exist before applying this migration.', 1;
GO

IF COL_LENGTH('dbo.AssessmentVersions', 'SkillLevelId') IS NULL
    ALTER TABLE dbo.AssessmentVersions ADD SkillLevelId INT NULL;
GO

IF NOT EXISTS
(
    SELECT 1
    FROM sys.foreign_keys
    WHERE name = 'FK_AssessmentVersions_SkillLevels'
      AND parent_object_id = OBJECT_ID('dbo.AssessmentVersions')
)
BEGIN
    ALTER TABLE dbo.AssessmentVersions
    ADD CONSTRAINT FK_AssessmentVersions_SkillLevels
        FOREIGN KEY (SkillLevelId)
        REFERENCES dbo.SkillLevels(SkillLevelId);
END;
GO

IF OBJECT_ID('dbo.QuestionBank', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.QuestionBank
    (
        QuestionBankId INT IDENTITY(1,1) NOT NULL
            CONSTRAINT PK_QuestionBank PRIMARY KEY,
        SkillId INT NULL,
        QuestionText NVARCHAR(2000) NOT NULL,
        OptionA NVARCHAR(1000) NOT NULL,
        OptionB NVARCHAR(1000) NOT NULL,
        OptionC NVARCHAR(1000) NULL,
        OptionD NVARCHAR(1000) NULL,
        CorrectOption CHAR(1) NOT NULL,
        DifficultyLevel NVARCHAR(30) NOT NULL,
        IsActive BIT NOT NULL
            CONSTRAINT DF_QuestionBank_IsActive DEFAULT (1),
        CreatedAt DATETIME2 NOT NULL
            CONSTRAINT DF_QuestionBank_CreatedAt DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT CK_QuestionBank_CorrectOption
            CHECK (CorrectOption IN ('A', 'B', 'C', 'D')),
        CONSTRAINT FK_QuestionBank_Skills
            FOREIGN KEY (SkillId) REFERENCES dbo.Skills(SkillId)
    );
END;
GO

IF COL_LENGTH('dbo.AssessmentQuestions', 'QuestionBankId') IS NULL
    ALTER TABLE dbo.AssessmentQuestions ADD QuestionBankId INT NULL;
GO

IF NOT EXISTS
(
    SELECT 1
    FROM sys.foreign_keys
    WHERE name = 'FK_AssessmentQuestions_QuestionBank'
      AND parent_object_id = OBJECT_ID('dbo.AssessmentQuestions')
)
BEGIN
    ALTER TABLE dbo.AssessmentQuestions
    ADD CONSTRAINT FK_AssessmentQuestions_QuestionBank
        FOREIGN KEY (QuestionBankId)
        REFERENCES dbo.QuestionBank(QuestionBankId);
END;
GO

IF COL_LENGTH('dbo.CourseLessons', 'SkillId') IS NULL
    ALTER TABLE dbo.CourseLessons ADD SkillId INT NULL;
GO

IF COL_LENGTH('dbo.CourseLessons', 'SkillLevelId') IS NULL
    ALTER TABLE dbo.CourseLessons ADD SkillLevelId INT NULL;
GO

IF NOT EXISTS
(
    SELECT 1
    FROM sys.foreign_keys
    WHERE name = 'FK_CourseLessons_CourseSkills'
      AND parent_object_id = OBJECT_ID('dbo.CourseLessons')
)
BEGIN
    ALTER TABLE dbo.CourseLessons
    ADD CONSTRAINT FK_CourseLessons_CourseSkills
        FOREIGN KEY (CourseId, SkillId)
        REFERENCES dbo.CourseSkills(CourseId, SkillId);
END;
GO

IF NOT EXISTS
(
    SELECT 1
    FROM sys.foreign_keys
    WHERE name = 'FK_CourseLessons_SkillLevels'
      AND parent_object_id = OBJECT_ID('dbo.CourseLessons')
)
BEGIN
    ALTER TABLE dbo.CourseLessons
    ADD CONSTRAINT FK_CourseLessons_SkillLevels
        FOREIGN KEY (SkillLevelId)
        REFERENCES dbo.SkillLevels(SkillLevelId);
END;
GO

IF COL_LENGTH('dbo.Courses', 'FinalAssessmentVersionId') IS NULL
    ALTER TABLE dbo.Courses ADD FinalAssessmentVersionId INT NULL;
GO

IF COL_LENGTH('dbo.AssessmentAttempts', 'CourseId') IS NULL
    ALTER TABLE dbo.AssessmentAttempts ADD CourseId INT NULL;
GO

IF NOT EXISTS
(
    SELECT 1
    FROM sys.foreign_keys
    WHERE name = 'FK_AssessmentAttempts_Courses'
      AND parent_object_id = OBJECT_ID('dbo.AssessmentAttempts')
)
BEGIN
    ALTER TABLE dbo.AssessmentAttempts
    ADD CONSTRAINT FK_AssessmentAttempts_Courses
        FOREIGN KEY (CourseId)
        REFERENCES dbo.Courses(CourseId);
END;
GO

IF NOT EXISTS
(
    SELECT 1
    FROM sys.foreign_keys
    WHERE name = 'FK_Courses_FinalAssessmentVersion'
      AND parent_object_id = OBJECT_ID('dbo.Courses')
)
BEGIN
    ALTER TABLE dbo.Courses
    ADD CONSTRAINT FK_Courses_FinalAssessmentVersion
        FOREIGN KEY (FinalAssessmentVersionId)
        REFERENCES dbo.AssessmentVersions(AssessmentVersionId);
END;
GO

IF OBJECT_ID('dbo.CourseLessonCompletions', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.CourseLessonCompletions
    (
        LearnerId INT NOT NULL,
        LessonId INT NOT NULL,
        CompletedAt DATETIME2 NOT NULL
            CONSTRAINT DF_CourseLessonCompletions_CompletedAt
            DEFAULT GETDATE(),

        CONSTRAINT PK_CourseLessonCompletions
            PRIMARY KEY (LearnerId, LessonId),

        CONSTRAINT FK_CourseLessonCompletions_Learners
            FOREIGN KEY (LearnerId)
            REFERENCES dbo.LearnerProfiles(LearnerId),

        CONSTRAINT FK_CourseLessonCompletions_Lessons
            FOREIGN KEY (LessonId)
            REFERENCES dbo.CourseLessons(LessonId)
    );
END;
GO

-- Backfill only when a course has exactly one skill and the level matches its difficulty.
BEGIN TRANSACTION;

;WITH SingleSkillCourses AS
(
    SELECT CourseId, MIN(SkillId) AS SkillId
    FROM dbo.CourseSkills
    GROUP BY CourseId
    HAVING COUNT(*) = 1
)
UPDATE CL
SET SkillId = SingleSkillCourses.SkillId
FROM dbo.CourseLessons CL
INNER JOIN dbo.Courses C ON C.CourseId = CL.CourseId
INNER JOIN SingleSkillCourses
    ON SingleSkillCourses.CourseId = CL.CourseId
INNER JOIN dbo.SkillLevels SL ON SL.SkillLevelId = CL.SkillLevelId
WHERE CL.SkillId IS NULL
  AND
  (
      (C.Difficulty = 'Beginner' AND SL.LevelNumber BETWEEN 0 AND 1)
      OR (C.Difficulty = 'Intermediate' AND SL.LevelNumber BETWEEN 2 AND 3)
      OR (C.Difficulty = 'Advanced' AND SL.LevelNumber BETWEEN 4 AND 5)
  );

;WITH MatchingFinalAssessments AS
(
    SELECT
        C.CourseId,
        AV.AssessmentVersionId,
        COUNT(*) OVER (PARTITION BY C.CourseId) AS MatchCount
    FROM dbo.Courses C
    INNER JOIN dbo.Assessments A
        ON A.AssessmentType = 'MCQ'
       AND A.AssessmentName =
           REPLACE(C.CourseName, ' - ', ' ') + ' - Final Examination'
    INNER JOIN dbo.AssessmentVersions AV
        ON AV.AssessmentId = A.AssessmentId
       AND AV.VersionStatus = 'Published'
    WHERE EXISTS
    (
        SELECT 1
        FROM dbo.AssessmentQuestions Q
        WHERE Q.AssessmentVersionId = AV.AssessmentVersionId
    )
)
UPDATE C
SET FinalAssessmentVersionId = MatchingFinalAssessments.AssessmentVersionId
FROM dbo.Courses C
INNER JOIN MatchingFinalAssessments
    ON MatchingFinalAssessments.CourseId = C.CourseId
   AND MatchingFinalAssessments.MatchCount = 1
WHERE C.FinalAssessmentVersionId IS NULL;

COMMIT TRANSACTION;
GO

SELECT
    C.CourseId,
    C.CourseName,
    CL.LessonId,
    CL.DisplayOrder,
    CL.LessonTitle,
    S.SkillName,
    SL.LevelNumber,
    SL.LevelName
FROM dbo.Courses C
INNER JOIN dbo.CourseLessons CL ON CL.CourseId = C.CourseId
LEFT JOIN dbo.Skills S ON S.SkillId = CL.SkillId
LEFT JOIN dbo.SkillLevels SL ON SL.SkillLevelId = CL.SkillLevelId
ORDER BY C.CourseId, CL.DisplayOrder;
GO
