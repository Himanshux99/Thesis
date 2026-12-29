-- Domains move from the department to each batch. Every batch gets a copy of the list.
ALTER TABLE "Domain" ADD COLUMN "cycleId" TEXT;
ALTER TABLE "Domain" ALTER COLUMN "departmentId" DROP NOT NULL;
ALTER TABLE "Domain" DROP CONSTRAINT "Domain_departmentId_fkey";
DROP INDEX "Domain_departmentId_name_key";

INSERT INTO "Domain" ("id", "cycleId", "name", "active")
  SELECT d."id" || '_' || c."id", c."id", d."name", d."active"
  FROM "Domain" d JOIN "Cycle" c ON c."departmentId" = d."departmentId";
-- A team keeps what it chose, in its own batch.
INSERT INTO "_DomainToTeam" ("A", "B")
  SELECT j."A" || '_' || t."cycleId", j."B" FROM "_DomainToTeam" j JOIN "Team" t ON t."id" = j."B";
INSERT INTO "_expertise" ("A", "B")
  SELECT j."A" || '_' || c."id", j."B"
  FROM "_expertise" j JOIN "Domain" d ON d."id" = j."A" JOIN "Cycle" c ON c."departmentId" = d."departmentId";
-- The originals, and their links with them. A department with no batch keeps none.
DELETE FROM "Domain" WHERE "cycleId" IS NULL;

ALTER TABLE "Domain" DROP COLUMN "departmentId";
ALTER TABLE "Domain" ALTER COLUMN "cycleId" SET NOT NULL;
CREATE UNIQUE INDEX "Domain_cycleId_name_key" ON "Domain"("cycleId", "name");
ALTER TABLE "Domain" ADD CONSTRAINT "Domain_cycleId_fkey" FOREIGN KEY ("cycleId") REFERENCES "Cycle"("id") ON DELETE CASCADE ON UPDATE CASCADE;
