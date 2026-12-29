-- Saved topic drafts. Only adds a table.
CREATE TABLE "TopicDraft" (
    "id" TEXT NOT NULL,
    "teamId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "links" TEXT[],
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "TopicDraft_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "TopicDraft_teamId_idx" ON "TopicDraft"("teamId");
ALTER TABLE "TopicDraft" ADD CONSTRAINT "TopicDraft_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "Team"("id") ON DELETE CASCADE ON UPDATE CASCADE;
