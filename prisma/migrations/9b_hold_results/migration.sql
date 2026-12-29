-- Results now wait for the last round to end, so the column holds "hidden since" instead of "shown at".
ALTER TABLE "Cycle" RENAME COLUMN "resultsAt" TO "resultsHeldSince";

-- Held again: runs not yet shown, and runs with a round still ahead.
UPDATE "Cycle" c SET "resultsHeldSince" = CASE
  WHEN c."resultsHeldSince" IS NULL OR EXISTS (SELECT 1 FROM "Round" r WHERE r."cycleId" = c.id AND r.deadline > now())
  THEN c."allocationStartedAt"
END;
