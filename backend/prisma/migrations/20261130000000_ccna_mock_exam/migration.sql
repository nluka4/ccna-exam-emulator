-- Adds CCNA blueprint domains, imported-source metadata, drag-and-drop/lab question
-- types, and timed forward-only mock exam state. Purely additive: no existing column
-- or row is dropped, and Question.topicId only becomes optional.

-- CreateEnum
CREATE TYPE "CcnaDomain" AS ENUM ('NETWORK_FUNDAMENTALS', 'NETWORK_ACCESS', 'IP_CONNECTIVITY', 'IP_SERVICES', 'SECURITY_FUNDAMENTALS', 'AUTOMATION_PROGRAMMABILITY');

-- CreateEnum
CREATE TYPE "ExamMode" AS ENUM ('PRACTICE', 'MOCK');

-- AlterEnum (PostgreSQL 12+ allows several ADD VALUE statements in one migration)

ALTER TYPE "QuestionType" ADD VALUE 'DRAG_AND_DROP';
ALTER TYPE "QuestionType" ADD VALUE 'LAB';
ALTER TYPE "QuestionType" ADD VALUE 'OTHER';

-- AlterTable
ALTER TABLE "ExamAttempt" ADD COLUMN     "currentPosition" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "deadlineAt" TIMESTAMP(3),
ADD COLUMN     "domainQuotas" JSONB,
ADD COLUMN     "domainResults" JSONB,
ADD COLUMN     "durationMinutes" INTEGER,
ADD COLUMN     "mode" "ExamMode" NOT NULL DEFAULT 'PRACTICE';

-- AlterTable
ALTER TABLE "ExamAttemptQuestion" ADD COLUMN     "lockedAt" TIMESTAMP(3),
ADD COLUMN     "response" JSONB;

-- AlterTable
ALTER TABLE "ImportBatch" ADD COLUMN     "details" JSONB,
ADD COLUMN     "sourceKind" TEXT NOT NULL DEFAULT 'CSV',
ADD COLUMN     "storagePath" TEXT;

-- AlterTable
ALTER TABLE "Question" ADD COLUMN     "answerImagePath" TEXT,
ADD COLUMN     "answerKnown" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "codeBlock" TEXT,
ADD COLUMN     "domain" "CcnaDomain",
ADD COLUMN     "dragDrop" JSONB,
ADD COLUMN     "exhibitApprovedAt" TIMESTAMP(3),
ADD COLUMN     "exhibitImagePath" TEXT,
ADD COLUMN     "exhibitRequired" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "importBatchId" UUID,
ADD COLUMN     "questionImagePath" TEXT,
ADD COLUMN     "rawCorrectAnswer" TEXT,
ADD COLUMN     "rawOptions" TEXT,
ADD COLUMN     "referencesText" TEXT,
ADD COLUMN     "reviewFlags" JSONB,
ADD COLUMN     "reviewResolvedAt" TIMESTAMP(3),
ADD COLUMN     "sourceCategory" TEXT,
ADD COLUMN     "sourceExam" TEXT,
ADD COLUMN     "sourcePages" TEXT,
ADD COLUMN     "sourceQuestionNumber" INTEGER,
ALTER COLUMN "topicId" DROP NOT NULL;

-- CreateIndex
CREATE INDEX "ExamAttempt_mode_status_idx" ON "ExamAttempt"("mode", "status");

-- CreateIndex
CREATE INDEX "Question_domain_idx" ON "Question"("domain");

-- CreateIndex
CREATE INDEX "Question_sourceExam_sourceQuestionNumber_idx" ON "Question"("sourceExam", "sourceQuestionNumber");

-- Data backfill: assign a CCNA blueprint domain to existing questions from their
-- Jeremy's IT Lab course day. Only rows without a domain are touched, so re-running
-- the statement is harmless, and the mapping can be corrected later in the question bank.
UPDATE "Question" AS q
SET "domain" = (CASE
    WHEN t."dayNumber" IN (11, 12, 24, 25, 26, 27, 28, 29) THEN 'IP_CONNECTIVITY'
    WHEN t."dayNumber" BETWEEN 1 AND 15 THEN 'NETWORK_FUNDAMENTALS'
    WHEN t."dayNumber" BETWEEN 16 AND 23 THEN 'NETWORK_ACCESS'
    WHEN t."dayNumber" BETWEEN 30 AND 33 THEN 'NETWORK_FUNDAMENTALS'
    WHEN t."dayNumber" IN (34, 35) THEN 'SECURITY_FUNDAMENTALS'
    WHEN t."dayNumber" = 36 THEN 'NETWORK_ACCESS'
    WHEN t."dayNumber" BETWEEN 37 AND 47 THEN 'IP_SERVICES'
    WHEN t."dayNumber" BETWEEN 48 AND 51 THEN 'SECURITY_FUNDAMENTALS'
    WHEN t."dayNumber" BETWEEN 52 AND 55 THEN 'NETWORK_FUNDAMENTALS'
    WHEN t."dayNumber" IN (56, 58) THEN 'NETWORK_ACCESS'
    WHEN t."dayNumber" = 57 THEN 'SECURITY_FUNDAMENTALS'
    WHEN t."dayNumber" BETWEEN 59 AND 63 THEN 'AUTOMATION_PROGRAMMABILITY'
    ELSE NULL
  END)::"CcnaDomain"
FROM "Topic" AS t
WHERE q."topicId" = t."id" AND q."domain" IS NULL;
