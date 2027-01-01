import { beforeAll, describe, expect, it } from "vitest";
import { POST as createTeam } from "@/app/api/teams/route";
import { POST as joinTeam } from "@/app/api/teams/join/route";
import { POST as lockTeam } from "@/app/api/teams/lock/route";
import { POST as leaveTeam } from "@/app/api/teams/leave/route";
import { POST as deleteTeam } from "@/app/api/teams/delete/route";
import { POST as changeLeader } from "@/app/api/teams/leader/route";
import { POST as removeMember } from "@/app/api/teams/remove/route";
import { POST as invite } from "@/app/api/teams/invites/route";
import { POST as answerInvite } from "@/app/api/teams/invites/[id]/route";
import { POST as search } from "@/app/api/teams/search/route";
import { POST as signUp } from "@/app/api/signup/route";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { call, cookieFor, newTeam } from "./http";
import { createWorld, PASSWORD } from "./world";

const memberCount = (teamId: string) => db.teamMember.count({ where: { teamId } });

describe("sign-up", () => {
  it("Better Auth's own sign-up is closed", async () => {
    const response = await auth.api.signUpEmail({
      body: { email: "intruder@vit.edu.in", password: PASSWORD, name: "x" } as never,
      asResponse: true,
    });
    expect(response.status).toBe(400);
  });

  it("creates students only, on the college domain, once", async () => {
    const w = await createWorld();
    const email = `new.${w.department.code}@vit.edu.in`.toLowerCase();
    const body = { name: "New", email, password: PASSWORD, departmentId: w.department.id, branch: "IT", division: "a", rollNumber: "r1" };
    expect((await call(signUp, null, { ...body, email: "x@gmail.com" })).status).toBe(400);
    expect((await call(signUp, null, { ...body, role: "super_admin" })).status).toBe(400);
    expect((await call(signUp, null, { ...body, password: "short" })).status).toBe(400);
    expect((await call(signUp, null, body)).status).toBe(201);
    expect((await call(signUp, null, body)).status).toBe(409);
    expect((await call(signUp, null, { ...body, email: `b.${email}` })).status).toBe(409); // same roll number
    expect(await db.user.findUnique({ where: { email } })).toMatchObject({ role: "student", branch: "IT", division: "A", rollNumber: "R1", cycleId: w.cycle.id });
  });
});

describe("invites", () => {
  it("an invite to an unknown email is waiting when that person signs up", async () => {
    const w = await createWorld({ students: 1 });
    const leader = w.students[0];
    const team = await newTeam(leader);
    const email = `later.${w.department.code}@vit.edu.in`.toLowerCase();
    expect((await call(invite, leader, { email: "x@gmail.com" })).status).toBe(400);
    expect((await call(invite, leader, { email })).status).toBe(200);
    expect((await call(invite, leader, { email })).status).toBe(409);

    await call(signUp, null, { name: "Later", email, password: PASSWORD, departmentId: w.department.id, branch: "IT", division: "A", rollNumber: "L1" });
    const later = await db.user.findUniqueOrThrow({ where: { email } });
    const { id } = await db.teamInvite.findFirstOrThrow({ where: { teamId: team.id } });
    expect((await call(answerInvite, leader, { action: "accept" }, id)).status).toBe(404); // not yours to accept
    expect((await call(answerInvite, later, { action: "accept" }, id)).status).toBe(200);
    expect(await memberCount(team.id)).toBe(2);
    expect(await db.teamInvite.count({ where: { teamId: team.id } })).toBe(0);
  });

  it("search finds only unteamed students of the department; the leader cancels, the student declines", async () => {
    const w = await createWorld({ students: 3, mentors: 1 });
    const other = await createWorld({ students: 1 });
    const [leader, free, busy] = w.students;
    await newTeam(leader);
    await newTeam(busy);
    const found = await call(search, leader, { query: w.department.code.slice(2) });
    expect(found.body.students.map((s: { email: string; inTeam: boolean }) => [s.email, s.inTeam])).toEqual([
      [free.email, false],
      [busy.email, true],
    ]);
    expect((await call(search, free, { query: "stu" })).status).toBe(404); // not in a team
    for (const email of [busy.email, w.mentors[0].email, other.students[0].email]) {
      expect((await call(invite, leader, { email })).status).toBe(409);
    }
    const invited = async () => {
      expect((await call(invite, leader, { email: free.email })).status).toBe(200);
      return (await db.teamInvite.findFirstOrThrow({ where: { email: free.email } })).id;
    };
    const first = await invited();
    expect((await call(answerInvite, free, { action: "cancel" }, first)).status).toBe(404);
    expect((await call(answerInvite, leader, { action: "cancel" }, first)).status).toBe(200);
    expect((await call(answerInvite, free, { action: "decline" }, await invited())).status).toBe(200);
    expect(await db.teamInvite.count({ where: { email: free.email } })).toBe(0);
  });
});

describe("leaving, removing, handing over and deleting", () => {
  it("works before lock and is frozen after", async () => {
    const w = await createWorld({ students: 3 });
    const [leader, b, c] = w.students;
    const team = await newTeam(leader, b, c);
    expect((await call(leaveTeam, leader)).status).toBe(409);
    expect((await call(removeMember, b, { userId: c.id })).status).toBe(403);
    expect((await call(removeMember, leader, { userId: c.id })).status).toBe(200);
    expect((await call(changeLeader, leader, { userId: c.id })).status).toBe(404);
    expect((await call(changeLeader, leader, { userId: b.id })).status).toBe(200);
    expect((await call(leaveTeam, leader)).status).toBe(200);
    expect(await memberCount(team.id)).toBe(1);
    expect((await call(lockTeam, b)).status).toBe(200);
    expect((await call(deleteTeam, b)).status).toBe(409);
    const second = await newTeam(c);
    expect((await call(deleteTeam, c)).status).toBe(200);
    expect(await db.team.count({ where: { id: second.id } })).toBe(0);
  });
});

describe("teams", () => {
  let w: Awaited<ReturnType<typeof createWorld>>;
  beforeAll(async () => {
    w = await createWorld({ students: 12, mentors: 1 });
  });

  it("creator becomes leader and gets a 6 character code without look-alikes", async () => {
    const team = await newTeam(w.students[0]);
    expect(team.code).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
    const saved = await db.team.findUniqueOrThrow({ where: { id: team.id } });
    expect(saved).toMatchObject({ leaderId: w.students[0].id, departmentId: w.department.id, cycleId: w.cycle.id });
    expect(await memberCount(team.id)).toBe(1);
  });

  it("a student joins by code, in any letter case", async () => {
    const team = await newTeam(w.students[1]);
    const joined = await call(joinTeam, w.students[2], { code: ` ${team.code.toLowerCase()} ` });
    expect(joined.status).toBe(200);
    expect(await memberCount(team.id)).toBe(2);
  });

  it("refuses a second team, whether created or joined", async () => {
    const [a, b] = [w.students[3], w.students[4]];
    await newTeam(a);
    const other = await newTeam(b);
    expect((await call(createTeam, a)).status).toBe(409);
    expect((await call(joinTeam, a, { code: other.code })).status).toBe(409);
    expect(await db.teamMember.count({ where: { userId: a.id } })).toBe(1);
  });

  it("refuses a fifth member", async () => {
    const x = await createWorld({ students: 5 });
    const [leader, b, c, d, e] = x.students;
    const team = await newTeam(leader, b, c, d);
    expect((await call(joinTeam, e, { code: team.code })).status).toBe(409);
    expect(await memberCount(team.id)).toBe(4);
  });

  it("never exceeds 4 when two join at the same moment", async () => {
    const x = await createWorld({ students: 5 });
    const [leader, b, c, d, e] = x.students;
    const team = await newTeam(leader, b, c);
    await Promise.all([cookieFor(d), cookieFor(e)]);
    const results = await Promise.all([d, e].map((s) => call(joinTeam, s, { code: team.code })));
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(await memberCount(team.id)).toBe(4);
  });

  it("only the leader can lock, once, and a locked team takes no one", async () => {
    const [leader, member, late] = [w.students[5], w.students[6], w.students[7]];
    const team = await newTeam(leader, member);
    expect((await call(lockTeam, member)).status).toBe(403);
    expect((await call(lockTeam, leader)).status).toBe(200);
    expect((await call(lockTeam, leader)).status).toBe(409);
    expect((await call(joinTeam, late, { code: team.code })).status).toBe(409);
    expect(await memberCount(team.id)).toBe(2);
  });

  it("an unknown code and another department's code are both not found", async () => {
    const x = await createWorld({ students: 1 });
    const team = await newTeam(w.students[8]);
    expect((await call(joinTeam, x.students[0], { code: team.code })).status).toBe(404);
    expect((await call(joinTeam, w.students[9], { code: "000000" })).status).toBe(404);
    expect(await memberCount(team.id)).toBe(1);
  });
});

describe("team APIs refuse outsiders", () => {
  it.each([
    ["create", createTeam, {}],
    ["join", joinTeam, { code: "ABCDEF" }],
    ["lock", lockTeam, {}],
    ["leave", leaveTeam, {}],
    ["delete", deleteTeam, {}],
    ["leader", changeLeader, { userId: "x" }],
    ["remove", removeMember, { userId: "x" }],
    ["invite", invite, { email: "a@vit.edu.in" }],
    ["answer", answerInvite, { action: "accept" }],
    ["search", search, { query: "abc" }],
  ] as const)("%s: 401 logged out, 403 wrong role, 400 unknown field", async (_name, handler, body) => {
    const w = await createWorld({ students: 1, mentors: 1 });
    await cookieFor(w.students[0]);
    expect((await call(handler, null, body)).status).toBe(401);
    expect((await call(handler, w.mentors[0], body)).status).toBe(403);
    expect((await call(handler, w.students[0], { ...body, role: "super_admin" })).status).toBe(400);
  });
});
