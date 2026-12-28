-- Features carried over from the old site. Only adds columns.
ALTER TABLE "Domain" ADD COLUMN "active" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "Team" ADD COLUMN "meetLink" TEXT;
ALTER TABLE "Upload" ADD COLUMN "project" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Message" ADD COLUMN "thread" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Review" ADD COLUMN "category" TEXT,
ADD COLUMN "projectType" TEXT,
ADD COLUMN "remarks" TEXT,
ADD COLUMN "feedback" TEXT,
ADD COLUMN "meetLink" TEXT;
