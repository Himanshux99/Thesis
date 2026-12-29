import { expect, it } from "vitest";
import { POST as manageUser } from "@/app/api/admin/users/[id]/route";
import { db } from "@/lib/db";
import { changeList, createCycle } from "@/modules/workflow/cycle";
import { call } from "./http";
import { createWorld } from "./world";

it("each batch has its own domains and expertise, and a new batch copies them", async () => {
  const w = await createWorld({ mentors: 1 });
  const admin = await w.addAdmin();
  const [mentor] = w.mentors;
  const viewer = (cycleId: string) => ({ user: { id: admin.id }, scope: { cycleId, departmentId: w.department.id } }) as never;
  const inBatch = (cycleId: string) => db.domain.findMany({ where: { cycleId }, include: { mentors: { select: { id: true } } } });

  await changeList(viewer(w.cycle.id), { action: "add", value: "Web" });
  const [web] = await inBatch(w.cycle.id);
  expect((await call(manageUser, admin, { action: "expertise", domainIds: [web.id] }, mentor.id)).status).toBe(200);

  await createCycle(viewer(w.cycle.id), "Next");
  const next = await db.cycle.findFirstOrThrow({ where: { departmentId: w.department.id, name: "Next" } });
  expect(await inBatch(next.id)).toMatchObject([{ name: "Web", mentors: [{ id: mentor.id }] }]);

  await changeList(viewer(next.id), { action: "add", value: "AI" });
  expect(await inBatch(w.cycle.id)).toHaveLength(1);

  // Clearing expertise on one batch leaves the other's.
  const { setExpertise } = await import("@/modules/users/admin");
  await setExpertise(viewer(w.cycle.id), mentor.id, []);
  expect((await db.user.findUniqueOrThrow({ where: { id: mentor.id }, include: { expertise: true } })).expertise).toHaveLength(1);
});
