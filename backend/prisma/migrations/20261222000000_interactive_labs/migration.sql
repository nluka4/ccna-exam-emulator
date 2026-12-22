-- AlterTable
ALTER TABLE "ExamAttempt" ADD COLUMN     "earnedPoints" DOUBLE PRECISION,
ADD COLUMN     "labCount" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "ExamAttemptQuestion" ADD COLUMN     "earnedFraction" DOUBLE PRECISION;

-- CreateTable
CREATE TABLE "LabDefinition" (
    "id" UUID NOT NULL,
    "externalId" TEXT NOT NULL,
    "questionId" UUID,
    "version" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "domain" "CcnaDomain" NOT NULL,
    "tags" TEXT[],
    "content" JSON NOT NULL,
    "contentHash" TEXT NOT NULL,
    "verifiedAt" TIMESTAMP(3),
    "unavailableReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LabDefinition_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LabSession" (
    "id" UUID NOT NULL,
    "labId" UUID,
    "externalId" TEXT NOT NULL,
    "mode" "ExamMode" NOT NULL DEFAULT 'PRACTICE',
    "status" "ExamStatus" NOT NULL DEFAULT 'IN_PROGRESS',
    "attemptQuestionId" UUID,
    "definitionVersion" INTEGER NOT NULL,
    "definition" JSON NOT NULL,
    "state" JSON NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 0,
    "changed" BOOLEAN NOT NULL DEFAULT false,
    "deadlineAt" TIMESTAMP(3),
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "openedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "fraction" DOUBLE PRECISION,
    "grade" JSON,
    "hintsUsed" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LabSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LabCommand" (
    "id" UUID NOT NULL,
    "sessionId" UUID NOT NULL,
    "sequence" INTEGER NOT NULL,
    "requestId" UUID NOT NULL,
    "device" TEXT NOT NULL,
    "prompt" TEXT NOT NULL,
    "input" TEXT NOT NULL,
    "output" TEXT NOT NULL,
    "accepted" BOOLEAN NOT NULL,
    "clear" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LabCommand_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "LabDefinition_externalId_key" ON "LabDefinition"("externalId");

-- CreateIndex
CREATE UNIQUE INDEX "LabDefinition_questionId_key" ON "LabDefinition"("questionId");

-- CreateIndex
CREATE UNIQUE INDEX "LabSession_attemptQuestionId_key" ON "LabSession"("attemptQuestionId");

-- CreateIndex
CREATE INDEX "LabSession_externalId_mode_status_idx" ON "LabSession"("externalId", "mode", "status");

-- CreateIndex
CREATE INDEX "LabCommand_sessionId_requestId_idx" ON "LabCommand"("sessionId", "requestId");

-- CreateIndex
CREATE UNIQUE INDEX "LabCommand_sessionId_sequence_key" ON "LabCommand"("sessionId", "sequence");

-- AddForeignKey
ALTER TABLE "LabDefinition" ADD CONSTRAINT "LabDefinition_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "Question"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LabSession" ADD CONSTRAINT "LabSession_labId_fkey" FOREIGN KEY ("labId") REFERENCES "LabDefinition"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LabSession" ADD CONSTRAINT "LabSession_attemptQuestionId_fkey" FOREIGN KEY ("attemptQuestionId") REFERENCES "ExamAttemptQuestion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LabCommand" ADD CONSTRAINT "LabCommand_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "LabSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;
