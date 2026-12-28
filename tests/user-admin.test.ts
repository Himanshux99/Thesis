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
  expect((await act(admin, member.id, { action: "profile", name: "New", email: leader.email })).status).toBe(409);
  expect((await act(admin, member.id, { action: "profile", name: "New", email: `new.${member.email}` })).status).toBe(200);
  expect((await db.user.findUniqueOrThrow({ where: { id: member.id } })).name).toBe("New");

  expect((await act(admin, leader.id, { action: "delete" })).status).toBe(200);
  expect((await db.team.findUniqueOrThrow({ where: { id: team.id } })).leaderId).toBe(member.id);
  expect((await act(admin, mentor.id, { action: "delete" })).status).toBe(200);
  expect((await act(admin, member.id, { action: "delete" })).status).toBe(200);
  expect(await db.team.count({ where: { id: team.id } })).toBe(0);
  expect(await db.$transaction((tx) => nextGroupId(tx, w.cycle))).toBe(`${w.department.code}3`);
  expect(await db.user.count({ where: { id: { in: [leader.id, member.id, mentor.id] } } })).toBe(0);
});
