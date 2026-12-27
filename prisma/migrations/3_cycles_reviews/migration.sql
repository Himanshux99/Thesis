-- CreateEnum
CREATE TYPE "ReviewStatus" AS ENUM ('in_progress', 'submitted', 'rejected', 'completed');

-- DropIndex
DROP INDEX "User_departmentId_rollNumber_key";

-- AlterTable
ALTER TABLE "Cycle" ADD COLUMN     "formationDeadline" TIMESTAMP(3),
ADD COLUMN     "marking" JSONB,
ADD COLUMN     "minDomains" INTEGER NOT NULL DEFAULT 3;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "cycleId" TEXT,
ADD COLUMN     "disabledAt" TIMESTAMP(3),
ADD COLUMN     "isMentor" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "Team" ADD COLUMN     "groupId" TEXT;

-- AlterTable
ALTER TABLE "Upload" ADD COLUMN     "contributionId" TEXT;

-- CreateTable
CREATE TABLE "Domain" (
    "id" TEXT NOT NULL,
    "departmentId" TEXT NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "Domain_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Division" (
    "departmentId" TEXT NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "Division_pkey" PRIMARY KEY ("departmentId","name")
);

-- CreateTable
CREATE TABLE "Review" (
    "id" TEXT NOT NULL,
    "teamId" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "status" "ReviewStatus" NOT NULL DEFAULT 'in_progress',
    "completion" INTEGER,
    "reason" TEXT,
    "domain" TEXT,
    "qualityGrade" TEXT,
    "nature" TEXT,
    "submittedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "Review_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Contribution" (
    "id" TEXT NOT NULL,
    "reviewId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "text" TEXT NOT NULL,

    CONSTRAINT "Contribution_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Mark" (
    "reviewId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "marks" JSONB NOT NULL,

    CONSTRAINT "Mark_pkey" PRIMARY KEY ("reviewId","userId")
);

-- CreateTable
CREATE TABLE "Notification" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "link" TEXT,
    "dedupeKey" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "readAt" TIMESTAMP(3),

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PushSubscription" (
    "endpoint" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "p256dh" TEXT NOT NULL,
    "auth" TEXT NOT NULL,

    CONSTRAINT "PushSubscription_pkey" PRIMARY KEY ("endpoint")
);

-- CreateTable
CREATE TABLE "_DomainToTeam" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_DomainToTeam_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateIndex
CREATE UNIQUE INDEX "Domain_departmentId_name_key" ON "Domain"("departmentId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "Review_teamId_number_key" ON "Review"("teamId", "number");

-- CreateIndex
CREATE UNIQUE INDEX "Contribution_reviewId_userId_key" ON "Contribution"("reviewId", "userId");

-- CreateIndex
CREATE INDEX "Notification_userId_createdAt_idx" ON "Notification"("userId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Notification_userId_dedupeKey_key" ON "Notification"("userId", "dedupeKey");

-- CreateIndex
CREATE INDEX "PushSubscription_userId_idx" ON "PushSubscription"("userId");

-- CreateIndex
CREATE INDEX "_DomainToTeam_B_index" ON "_DomainToTeam"("B");

-- CreateIndex
CREATE UNIQUE INDEX "User_cycleId_rollNumber_key" ON "User"("cycleId", "rollNumber");

-- CreateIndex
CREATE UNIQUE INDEX "Team_cycleId_groupId_key" ON "Team"("cycleId", "groupId");

-- AddForeignKey
ALTER TABLE "Domain" ADD CONSTRAINT "Domain_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "Department"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Division" ADD CONSTRAINT "Division_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "Department"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_cycleId_fkey" FOREIGN KEY ("cycleId") REFERENCES "Cycle"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Upload" ADD CONSTRAINT "Upload_contributionId_fkey" FOREIGN KEY ("contributionId") REFERENCES "Contribution"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Review" ADD CONSTRAINT "Review_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "Team"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Contribution" ADD CONSTRAINT "Contribution_reviewId_fkey" FOREIGN KEY ("reviewId") REFERENCES "Review"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Mark" ADD CONSTRAINT "Mark_reviewId_fkey" FOREIGN KEY ("reviewId") REFERENCES "Review"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PushSubscription" ADD CONSTRAINT "PushSubscription_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_DomainToTeam" ADD CONSTRAINT "_DomainToTeam_A_fkey" FOREIGN KEY ("A") REFERENCES "Domain"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_DomainToTeam" ADD CONSTRAINT "_DomainToTeam_B_fkey" FOREIGN KEY ("B") REFERENCES "Team"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- One active cycle per department: keep the newest by name.
UPDATE "Cycle" c SET "active" = false WHERE c."active" AND EXISTS (
  SELECT 1 FROM "Cycle" n WHERE n."departmentId" = c."departmentId" AND n."active" AND n."name" > c."name");
CREATE UNIQUE INDEX "Cycle_active_department_key" ON "Cycle"("departmentId") WHERE "active";

-- Existing students join their team's cycle, else the active one. Their divisions become the list.
UPDATE "User" u SET "cycleId" = COALESCE(
  (SELECT m."cycleId" FROM "TeamMember" m JOIN "Cycle" c ON c."id" = m."cycleId" WHERE m."userId" = u."id" ORDER BY c."name" DESC LIMIT 1),
  (SELECT c."id" FROM "Cycle" c WHERE c."departmentId" = u."departmentId" AND c."active")
) WHERE u."role" = 'student';
INSERT INTO "Division" ("departmentId", "name")
  SELECT DISTINCT "departmentId", "division" FROM "User" WHERE "division" IS NOT NULL;

-- Group IDs for teams locked before they existed.
UPDATE "Team" t SET "groupId" = n."groupId" FROM (
  SELECT t2."id", d."code" || row_number() OVER (PARTITION BY t2."cycleId" ORDER BY t2."lockedAt", t2."id") AS "groupId"
  FROM "Team" t2 JOIN "Department" d ON d."id" = t2."departmentId" WHERE t2."lockedAt" IS NOT NULL
) n WHERE t."id" = n."id";

-- A review attachment has no topic either, so it must not count as the signed form.
DROP INDEX "Upload_signed_form_key";
CREATE UNIQUE INDEX "Upload_signed_form_key" ON "Upload"("teamId") WHERE "topicId" IS NULL AND "contributionId" IS NULL AND "ready";
