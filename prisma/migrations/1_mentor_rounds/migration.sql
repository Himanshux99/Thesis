-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "RequestStatus" ADD VALUE 'rejected';
ALTER TYPE "RequestStatus" ADD VALUE 'expired';
ALTER TYPE "RequestStatus" ADD VALUE 'cancelled';

-- DropIndex
DROP INDEX "AllocationRequest_teamId_key";

-- AlterTable
ALTER TABLE "AllocationRequest" ADD COLUMN     "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "decidedAt" TIMESTAMP(3),
ADD COLUMN     "rank" INTEGER,
ADD COLUMN     "round" INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE "Cycle" ADD COLUMN     "allocationStartedAt" TIMESTAMP(3),
ADD COLUMN     "mentorCapacity" INTEGER NOT NULL DEFAULT 3,
ADD COLUMN     "mentorsToRank" INTEGER NOT NULL DEFAULT 8,
ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- AlterTable
ALTER TABLE "Team" ADD COLUMN     "approvedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "division" TEXT,
ADD COLUMN     "rollNumber" TEXT;

-- CreateTable
CREATE TABLE "Round" (
    "cycleId" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "deadline" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Round_pkey" PRIMARY KEY ("cycleId","number")
);

-- CreateTable
CREATE TABLE "CycleMentor" (
    "cycleId" TEXT NOT NULL,
    "mentorId" TEXT NOT NULL,

    CONSTRAINT "CycleMentor_pkey" PRIMARY KEY ("cycleId","mentorId")
);

-- CreateTable
CREATE TABLE "TeamInvite" (
    "id" TEXT NOT NULL,
    "teamId" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TeamInvite_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MentorPreference" (
    "teamId" TEXT NOT NULL,
    "rank" INTEGER NOT NULL,
    "mentorId" TEXT NOT NULL,

    CONSTRAINT "MentorPreference_pkey" PRIMARY KEY ("teamId","rank")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "actorId" TEXT,
    "action" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "cycleId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "TeamInvite_email_idx" ON "TeamInvite"("email");

-- CreateIndex
CREATE UNIQUE INDEX "TeamInvite_teamId_email_key" ON "TeamInvite"("teamId", "email");

-- CreateIndex
CREATE UNIQUE INDEX "MentorPreference_teamId_mentorId_key" ON "MentorPreference"("teamId", "mentorId");

-- CreateIndex
CREATE INDEX "AuditLog_cycleId_createdAt_idx" ON "AuditLog"("cycleId", "createdAt");

-- CreateIndex
CREATE INDEX "AllocationRequest_cycleId_status_idx" ON "AllocationRequest"("cycleId", "status");

-- CreateIndex
CREATE INDEX "AllocationRequest_teamId_idx" ON "AllocationRequest"("teamId");

-- CreateIndex
CREATE UNIQUE INDEX "User_departmentId_rollNumber_key" ON "User"("departmentId", "rollNumber");

-- AddForeignKey
ALTER TABLE "Round" ADD CONSTRAINT "Round_cycleId_fkey" FOREIGN KEY ("cycleId") REFERENCES "Cycle"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CycleMentor" ADD CONSTRAINT "CycleMentor_cycleId_fkey" FOREIGN KEY ("cycleId") REFERENCES "Cycle"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CycleMentor" ADD CONSTRAINT "CycleMentor_mentorId_fkey" FOREIGN KEY ("mentorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeamInvite" ADD CONSTRAINT "TeamInvite_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "Team"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MentorPreference" ADD CONSTRAINT "MentorPreference_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "Team"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- One open request per team.
CREATE UNIQUE INDEX "AllocationRequest_open_team_key" ON "AllocationRequest"("teamId") WHERE "status" IN ('pending', 'accepted');
