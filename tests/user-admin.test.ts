import { expect, it } from "vitest";
import { POST as manageUser } from "@/app/api/admin/users/[id]/route";
import { db } from "@/lib/db";
import { nextGroupId } from "@/modules/teams/group";
import { call, newTeam } from "./http";
import { createWorld } from "./world";

it("the admin edits and deletes accounts; teams survive", async () => {
  const w = await createWorld({ students: 2, mentors: 1 });
  const admin = await w.addAdmin();
  const [leader, member] = w.students;
  const [mentor] = w.mentors;
  const team = await newTeam(leader, member);
  await db.team.update({ where: { id: team.id }, data: { groupId: `${w.department.code}1`, lockedAt: new Date() } });
  // A later locked team, so the freed number must not be handed out twice.
  await db.team.create({
    data: { code: team.id.slice(-12), leaderId: "none", cycleId: w.cycle.id, departmentId: w.department.id, groupId: `${w.department.code}2` },
  });
  await db.allocationRequest.create({
    data: { teamId: team.id, mentorId: mentor.id, status: "accepted", cycleId: w.cycle.id, departmentId: w.department.id },
  });
  const act = (user: typeof admin, id: string, body: object) => call(manageUser, user, body, id);

  expect((await act(leader, member.id, { action: "delete" })).status).toBe(403);
  expect((await act(admin, admin.id, { action: "delete" })).status).toBe(409);
  const account = { action: "account", name: "New", role: "student", cycleId: w.cycle.id, branch: "IT", division: "A", rollNumber: "R2" };
  expect((await act(admin, member.id, { ...account, email: leader.email })).status).toBe(409);
  expect((await act(admin, member.id, { ...account, email: `new.${member.email}` })).status).toBe(200);
  expect((await db.user.findUniqueOrThrow({ where: { id: member.id } })).name).toBe("New");

  expect((await act(admin, leader.id, { action: "delete" })).status).toBe(200);
  expect((await db.team.findUniqueOrThrow({ where: { id: team.id } })).leaderId).toBe(member.id);
  expect((await act(admin, mentor.id, { action: "delete" })).status).toBe(200);
  expect((await act(admin, member.id, { action: "delete" })).status).toBe(200);
  expect(await db.team.count({ where: { id: team.id } })).toBe(0);
  expect(await db.$transaction((tx) => nextGroupId(tx, w.cycle))).toBe(`${w.department.code}3`);
  expect(await db.user.count({ where: { id: { in: [leader.id, member.id, mentor.id] } } })).toBe(0);
});

it("moves people between batches and roles only where no record would break", async () => {
  const w = await createWorld({ students: 3, mentors: 1 });
  const other = await createWorld();
  const admin = await w.addAdmin();
  const [teamed, free, taken] = w.students;
  const [mentor] = w.mentors;
  const team = await newTeam(teamed);
  const next = await db.cycle.create({ data: { name: "Next", departmentId: w.department.id, divisions: { CS: ["B"] } } });
  const act = (id: string, body: object) => call(manageUser, admin, body, id);
  const save = async (id: string, change: object) => {
    const { name, email, role, cycleId, branch, division, rollNumber } = await db.user.findUniqueOrThrow({ where: { id } });
    const now = { name, email, role, cycleId: cycleId ?? undefined, branch: branch ?? undefined, division: division ?? undefined, rollNumber: rollNumber ?? `R${id.slice(0, 6)}` };
    return act(id, { action: "account", ...now, ...change });
  };
  const user = (id: string) => db.user.findUniqueOrThrow({ where: { id } });
  const into = { cycleId: next.id, branch: "CS", division: "B" };

  expect((await save(teamed.id, into)).status).toBe(409);
  expect((await save(free.id, { cycleId: next.id })).status).toBe(400); // that batch has no IT A
  expect((await save(free.id, { ...into, cycleId: other.cycle.id })).status).toBe(404);
  await db.user.update({ where: { id: taken.id }, data: { ...into, rollNumber: "SAME" } });
  expect((await save(free.id, { ...into, rollNumber: "same" })).status).toBe(409);
  expect((await user(free.id)).cycleId).toBe(w.cycle.id);
  expect((await save(free.id, into)).status).toBe(200);
  expect(await user(free.id)).toMatchObject({ cycleId: next.id, branch: "CS", division: "B" });

  expect((await save(teamed.id, { role: "mentor" })).status).toBe(409);
  expect((await save(admin.id, { role: "mentor" })).status).toBe(409);
  expect((await save(mentor.id, { role: "student", ...into })).status).toBe(409); // published in a batch
  expect((await save(free.id, { role: "mentor" })).status).toBe(200);
  expect(await user(free.id)).toMatchObject({ role: "mentor", cycleId: null, rollNumber: null, isMentor: false });
  expect((await save(free.id, { role: "student", ...into })).status).toBe(200);
  await db.allocationRequest.create({ data: { teamId: team.id, mentorId: mentor.id, status: "accepted", cycleId: w.cycle.id, departmentId: w.department.id } });
  expect((await save(mentor.id, { role: "super_admin" })).status).toBe(200);
  expect(await user(mentor.id)).toMatchObject({ role: "super_admin", isMentor: true });

  // Mentor batches: fixed once a batch starts allocating.
  const batches = (cycleIds: string[]) => act(mentor.id, { action: "batches", cycleIds });
  expect((await batches([w.cycle.id, other.cycle.id])).status).toBe(404);
  expect((await batches([w.cycle.id, next.id])).status).toBe(200);
  await db.cycle.update({ where: { id: next.id }, data: { allocationStartedAt: new Date() } });
  expect((await batches([w.cycle.id])).status).toBe(409);
  expect((await batches([next.id])).status).toBe(200);
  expect((await db.cycleMentor.findMany({ where: { mentorId: mentor.id } })).map((m) => m.cycleId)).toEqual([next.id]);

  expect((await act(other.cycle.id, { action: "batches", cycleIds: [] })).status).toBe(404);
  const stranger = await other.addAdmin();
  expect((await call(manageUser, stranger, { action: "batches", cycleIds: [] }, mentor.id)).status).toBe(404);
}, 300_000);
