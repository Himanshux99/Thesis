-- Divisions move from the department to each batch, as { branch: [divisions] }.
ALTER TABLE "Cycle" ADD COLUMN "divisions" JSONB;
ALTER TABLE "User" ADD COLUMN "branch" TEXT;
ALTER TABLE "PastEnrollment" ADD COLUMN "branch" TEXT;

-- Until now the branch was the department.
UPDATE "Cycle" c SET "divisions" = (
  SELECT jsonb_build_object(d."code", jsonb_agg(v."name" ORDER BY v."name"))
  FROM "Division" v JOIN "Department" d ON d."id" = v."departmentId"
  WHERE v."departmentId" = c."departmentId"
  GROUP BY d."code"
);
UPDATE "User" u SET "branch" = d."code" FROM "Department" d WHERE d."id" = u."departmentId" AND u."division" IS NOT NULL;
UPDATE "PastEnrollment" p SET "branch" = d."code" FROM "User" u JOIN "Department" d ON d."id" = u."departmentId" WHERE u."id" = p."userId" AND p."division" IS NOT NULL;

DROP TABLE "Division";
