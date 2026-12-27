import { expect, test, vi } from "vitest";
import { db } from "@/lib/db";
import { notifyAll } from "@/modules/notifications";
import { createWorld } from "./world";

test("a batch reaches every team in the same number of queries, and a keyed notice only once", async () => {
  const w = await createWorld({ students: 3, mentors: 1 });
  const scope = { cycleId: w.cycle.id, departmentId: w.department.id };
  const teams = [];
  for (const [i, student] of w.students.entries()) {
    const code = `${w.department.code.slice(2)}${i}`;
    teams.push(await db.team.create({ data: { ...scope, code, leaderId: student.id, members: { create: { userId: student.id, ...scope } } } }));
  }
  const messages = [
    ...teams.map((t) => ({ teamId: t.id, text: "Placed", key: "placed" })),
    { userIds: [w.mentors[0].id], text: "Waiting" },
    { userIds: [w.mentors[0].id], text: "Waiting" },
  ];
  const lookups = [vi.spyOn(db.teamMember, "findMany"), vi.spyOn(db.user, "findMany"), vi.spyOn(db.notification, "createManyAndReturn")];
  await notifyAll(messages);
  for (const spy of lookups) expect(spy).toHaveBeenCalledTimes(1);
  vi.restoreAllMocks();
  await notifyAll(messages);

  const ids = [...w.students, ...w.mentors].map((u) => u.id);
  const sent = await db.notification.findMany({ where: { userId: { in: ids } } });
  // Students once each despite two runs; the mentor's unkeyed notices all count.
  expect(sent.filter((n) => n.text === "Placed")).toHaveLength(3);
  expect(sent.filter((n) => n.text === "Waiting")).toHaveLength(4);
});
