import { expect, it } from "vitest";
import { POST as manageUser } from "@/app/api/admin/users/[id]/route";
import { db } from "@/lib/db";
import { listMentors } from "@/modules/allocation";
import { call } from "./http";
import { createWorld } from "./world";

it("the admin sets a mentor's expertise, only from their own department's domains", async () => {
  const w = await createWorld({ students: 1, mentors: 1 });
  const other = await createWorld();
  const admin = await w.addAdmin();
  const [mentor] = w.mentors;
  const web = await db.domain.create({ data: { departmentId: w.department.id, name: "Web" } });
  const foreign = await db.domain.create({ data: { departmentId: other.department.id, name: "Web" } });
  const set = (user: typeof admin, id: string, domainIds?: string[]) => call(manageUser, user, { action: "expertise", domainIds }, id);
  const listed = async () => (await listMentors({ scope: { cycleId: w.cycle.id, departmentId: w.department.id } } as never))[0].domains;

  expect((await set(mentor, mentor.id, [web.id])).status).toBe(403);
  expect((await set(admin, mentor.id, [foreign.id])).status).toBe(404);
  expect((await set(admin, w.students[0].id, [web.id])).status).toBe(409);
  expect((await set(admin, mentor.id, [web.id])).status).toBe(200);
  expect(await listed()).toEqual(["Web"]);
  expect((await set(admin, mentor.id)).status).toBe(200); // nothing ticked clears it
  expect(await listed()).toEqual([]);
});
