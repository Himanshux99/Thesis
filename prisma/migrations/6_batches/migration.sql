-- Several batches per department can now be active.
DROP INDEX "Cycle_active_department_key";

CREATE TABLE "PastEnrollment" (
    "userId" TEXT NOT NULL,
    "cycleId" TEXT NOT NULL,
    "division" TEXT,
    "rollNumber" TEXT,

    CONSTRAINT "PastEnrollment_pkey" PRIMARY KEY ("userId","cycleId")
);

CREATE INDEX "PastEnrollment_cycleId_idx" ON "PastEnrollment"("cycleId");

ALTER TABLE "PastEnrollment" ADD CONSTRAINT "PastEnrollment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "PastEnrollment" ADD CONSTRAINT "PastEnrollment_cycleId_fkey" FOREIGN KEY ("cycleId") REFERENCES "Cycle"("id") ON DELETE CASCADE ON UPDATE CASCADE;
