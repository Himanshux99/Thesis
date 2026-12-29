ALTER TABLE "Cycle" ADD COLUMN IF NOT EXISTS "resultsAt" TIMESTAMP(3);

-- Runs that already finished were shown to students as they went.
UPDATE "Cycle" c SET "resultsAt" = now()
WHERE c."allocationStartedAt" IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM "AllocationRequest" r WHERE r."cycleId" = c.id AND r.status = 'pending');
