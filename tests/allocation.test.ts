import { describe, expect, it } from "vitest";
import { POST as lockTeam } from "@/app/api/teams/lock/route";
import { POST as rank } from "@/app/api/teams/preferences/route";
import { POST as acceptRoute } from "@/app/api/mentor/requests/[id]/accept/route";
import { POST as rejectRoute } from "@/app/api/mentor/requests/[id]/reject/route";
import { POST as settings } from "@/app/api/admin/settings/route";
import { POST as start } from "@/app/api/admin/start/route";
import { POST as approve } from "@/app/api/admin/approve/route";
import { POST as match } from "@/app/api/admin/match/route";
import { POST as reset } from "@/app/api/admin/reset/route";
import { POST as remove } from "@/app/api/mentor/remove/route";
import { db } from "@/lib/db";
import { toInput } from "@/lib/time";
import { advanceExpired } from "@/modules/allocation";
import { getViewer } from "@/modules/auth/guard";
import { findTeam } from "@/modules/teams";
import { teamAccess } from "@/modules/topics/access";
import { call, cookieFor, newTeam, type User } from "./http";
import { createWorld } from "./world";

const inDays = (n: number) => toInput(new Date(Date.now() + n * 86_400_000));

const viewerOf = async (user: User) => getViewer(new Headers({ cookie: await cookieFor(user) }));

// Published mentors, 3 rounds, and one single-member team per student, approved by the admin.
async function setup({ teams, mentors, mentorsToRank = 2 }: { teams: number; mentors: number; mentorsToRank?: number }) {
  const w = await createWorld({ students: teams, mentors });
  const admin = await w.addAdmin();
  const saved = await call(settings, admin, {
    capacity: "3",
    mentorsToRank: String(mentorsToRank),
    mentorIds: w.mentors.map((m) => m.id),
    deadlines: [inDays(1), inDays(2), inDays(3), ""],
  });
  expect(saved.status).toBe(200);
  const ids: string[] = [];
  for (const student of w.students) {
    const team = await newTeam(student);
    expect((await call(lockTeam, student)).status).toBe(200);
    expect((await call(approve, admin, { teamId: team.id })).status).toBe(200);
    ids.push(team.id);
  }
  return { ...w, admin, teams: ids };
}

const ranks = (leader: User, ...mentors: User[]) => call(rank, leader, { mentorIds: mentors.map((m) => m.id) });
const open = (teamId: string) => db.allocationRequest.findFirst({ where: { teamId, status: { in: ["pending", "accepted"] } } });
const accept = (mentor: User, id: string) => call(acceptRoute, mentor, {}, id);
const reject = (mentor: User, id: string) => call(rejectRoute, mentor, {}, id);

describe("ranking and rounds", () => {
  it("an unapproved small team cannot rank; a ranking has exactly N different published mentors", async () => {
    const w = await createWorld({ students: 1, mentors: 3 });
    const other = await createWorld({ mentors: 1 });
    await db.cycle.update({ where: { id: w.cycle.id }, data: { mentorsToRank: 2 } });
    const [leader] = w.students;
    const [a, b] = w.mentors;
    const team = await newTeam(leader);
    expect((await ranks(leader, a, b)).status).toBe(409); // not locked
    await call(lockTeam, leader);
    expect((await ranks(leader, a, b)).status).toBe(409); // needs approval
    await call(approve, await w.addAdmin(), { teamId: team.id });
    expect((await ranks(leader, a)).status).toBe(400);
    expect((await ranks(leader, a, a)).status).toBe(400);
    expect((await ranks(leader, a, other.mentors[0])).status).toBe(404);
    expect((await ranks(leader, a, b)).status).toBe(200);
    expect((await ranks(leader, b, a)).status).toBe(200);
    expect(await db.mentorPreference.count({ where: { teamId: team.id } })).toBe(2);
  });

  it("start asks first choices; reject moves on; accept is final", async () => {
    const w = await setup({ teams: 2, mentors: 2 });
    const [a, b] = w.mentors;
    const [leader, silent] = w.students;
    await ranks(leader, a, b);
    expect((await call(start, w.admin)).status).toBe(200);
    expect((await call(start, w.admin)).status).toBe(409);
    expect((await ranks(leader, b, a)).status).toBe(409);
    expect(await open(w.teams[1])).toBeNull(); // never ranked: manual matching
    expect((await ranks(silent, a, b)).status).toBe(409);

    const first = (await open(w.teams[0]))!;
    expect(first).toMatchObject({ mentorId: a.id, round: 1, rank: 1 });
    expect((await accept(b, first.id)).status).toBe(404);
    expect((await reject(a, first.id)).status).toBe(200);
    const second = (await open(w.teams[0]))!;
    expect(second).toMatchObject({ mentorId: b.id, round: 2, rank: 2, status: "pending" });
    expect((await accept(b, second.id)).status).toBe(200);
    expect((await reject(b, second.id)).status).toBe(409);
    expect((await call(match, w.admin, { teamId: w.teams[0], mentorId: a.id })).status).toBe(409);
    const actions = await db.auditLog.findMany({ where: { cycleId: w.cycle.id }, select: { action: true } });
    expect(actions.map((x) => x.action)).toEqual(expect.arrayContaining(["request.rejected", "request.accepted", "allocation.started"]));
  });

  it("concurrent accepts never pass capacity, and the mentor's last slot moves the others on", async () => {
    const w = await setup({ teams: 4, mentors: 2 });
    const [a, b] = w.mentors;
    for (const student of w.students) await ranks(student, a, b);
    await call(start, w.admin);
    const ids = [];
    for (const teamId of w.teams) ids.push((await open(teamId))!.id);
    await cookieFor(a);
    const results = await Promise.all(ids.map((id) => accept(a, id)));
    expect(results.map((r) => r.status).sort()).toEqual([200, 200, 200, 409]);
    expect(await db.allocationRequest.count({ where: { mentorId: a.id, status: "accepted" } })).toBe(3);
    expect(await db.allocationRequest.findMany({ where: { mentorId: b.id } })).toMatchObject([{ status: "pending", round: 2 }]);
  });

  it("a missed deadline moves the team on once, and the late mentor cannot accept", async () => {
    const w = await setup({ teams: 1, mentors: 2 });
    const [a, b] = w.mentors;
    await ranks(w.students[0], a, b);
    await call(start, w.admin);
    const first = (await open(w.teams[0]))!;
    await db.round.update({ where: { cycleId_number: { cycleId: w.cycle.id, number: 1 } }, data: { deadline: new Date(Date.now() - 1000) } });
    expect((await accept(a, first.id)).status).toBe(409);
    const scope = { cycleId: w.cycle.id, departmentId: w.department.id };
    await advanceExpired(scope);
    await advanceExpired(scope);
    const all = await db.allocationRequest.findMany({ where: { teamId: w.teams[0] }, orderBy: { round: "asc" } });
    expect(all).toMatchObject([{ status: "expired" }, { mentorId: b.id, status: "pending", round: 2 }]);
  });

  it("manual matching cancels the pending request and may exceed capacity", async () => {
    const w = await setup({ teams: 4, mentors: 2 });
    const [a, b] = w.mentors;
    for (const student of w.students) await ranks(student, b, a);
    await call(start, w.admin);
    for (const teamId of w.teams) expect((await call(match, w.admin, { teamId, mentorId: a.id })).status).toBe(200);
    expect(await db.allocationRequest.count({ where: { mentorId: a.id, status: "accepted" } })).toBe(4);
    expect(await db.allocationRequest.count({ where: { cycleId: w.cycle.id, status: "pending" } })).toBe(0);
    expect(await db.auditLog.count({ where: { cycleId: w.cycle.id, action: "match.manual" } })).toBe(4);
  });
});

describe("settings", () => {
  it("round deadlines increase and lie ahead; mentors are fixed after start", async () => {
    const w = await createWorld({ mentors: 1 });
    const admin = await w.addAdmin();
    const base = { capacity: "3", mentorsToRank: "1", mentorIds: [w.mentors[0].id] };
    expect((await call(settings, admin, { ...base, deadlines: [inDays(2), inDays(1)] })).status).toBe(400);
    expect((await call(settings, admin, { ...base, deadlines: [inDays(-1)] })).status).toBe(400);
    expect((await call(settings, admin, { ...base, mentorsToRank: "2", deadlines: [inDays(1)] })).status).toBe(400);
    const deadlines = [inDays(1)];
    expect((await call(settings, admin, { ...base, deadlines })).status).toBe(200);
    expect((await call(start, admin)).status).toBe(200);
    expect((await call(settings, admin, { ...base, deadlines })).status).toBe(409);
    expect((await call(settings, admin, { capacity: "4", deadlines: [...deadlines, inDays(2)] })).status).toBe(200);
    expect((await call(settings, admin, { capacity: "3", deadlines })).status).toBe(409);
  });
});

describe("allocation APIs refuse outsiders", () => {
  it.each([
    ["rank", rank, { mentorIds: [] }, "student"],
    ["accept", acceptRoute, {}, "mentor super_admin"],
    ["reject", rejectRoute, {}, "mentor super_admin"],
    ["settings", settings, { capacity: "3", deadlines: [] }, "super_admin"],
    ["start", start, {}, "super_admin"],
    ["approve", approve, { teamId: "x" }, "super_admin"],
    ["match", match, { teamId: "x", mentorId: "x" }, "super_admin"],
  ] as const)("%s", async (_name, handler, body, allowed) => {
    const w = await createWorld({ students: 1, mentors: 1 });
    const users = { student: w.students[0], mentor: w.mentors[0], super_admin: await w.addAdmin() };
    expect((await call(handler, null, body)).status).toBe(401);
    for (const [other, user] of Object.entries(users)) {
      if (!allowed.split(" ").includes(other)) expect((await call(handler, user, body)).status).toBe(403);
    }
    expect((await call(handler, users[allowed.split(" ")[0] as keyof typeof users], { ...body, extra: 1 })).status).toBe(400);
  });

  it("an admin cannot touch another department's team or mentor", async () => {
    const w = await createWorld({ students: 1, mentors: 1 });
    const other = await createWorld({ mentors: 1 });
    const admin = await other.addAdmin();
    const team = await newTeam(w.students[0]);
    expect((await call(approve, admin, { teamId: team.id })).status).toBe(404);
    expect((await call(match, admin, { teamId: team.id, mentorId: other.mentors[0].id })).status).toBe(404);
  });
});

describe("ranking deadline", () => {
  it("is set by the admin before round 1, and closes rankings once it passes", async () => {
    const w = await setup({ teams: 1, mentors: 2 });
    const [leader] = w.students;
    const [a, b] = w.mentors;
    const save = (rankingDeadline?: string) =>
      call(settings, w.admin, {
        capacity: "3",
        mentorsToRank: "2",
        mentorIds: w.mentors.map((m) => m.id),
        deadlines: [inDays(2), inDays(3)],
        ...(rankingDeadline !== undefined && { rankingDeadline }),
      });
    const saved = async () => (await db.cycle.findUniqueOrThrow({ where: { id: w.cycle.id } })).rankingDeadline;

    expect((await save(inDays(-1))).status).toBe(400);
    expect((await save(inDays(2.5))).status).toBe(400); // after round 1
    expect((await save(inDays(1))).status).toBe(200);
    expect((await ranks(leader, a, b)).status).toBe(200);
    expect((await save()).status).toBe(200); // left out keeps it
    expect(await saved()).not.toBeNull();
    await db.cycle.update({ where: { id: w.cycle.id }, data: { rankingDeadline: new Date(Date.now() - 1000) } });
    expect((await ranks(leader, b, a)).status).toBe(409);
    expect((await save("")).status).toBe(200); // blank removes it
    expect((await ranks(leader, b, a)).status).toBe(200);
  });
});

describe("results stay hidden from students", () => {
  it("until the last round ends, then shows and tells each team once", async () => {
    const w = await setup({ teams: 2, mentors: 2 });
    const [a, b] = w.mentors;
    const [first, second] = w.students;
    await ranks(first, a, b);
    await ranks(second, b, a);
    await call(start, w.admin);
    const id = async (n: number) => (await open(w.teams[n]))!.id;
    const seen = async (student: User) => (await findTeam(await viewerOf(student)))!.requests.map((r) => r.status);
    const told = (student: User) => db.notification.count({ where: { userId: student.id, text: { contains: "mentor" } } });
    const access = async (student: User, n: number) => teamAccess(await viewerOf(student), w.teams[n]);

    expect((await accept(a, await id(0))).status).toBe(200);
    expect((await reject(b, await id(1))).status).toBe(200);
    expect(await seen(first)).toEqual([]);
    expect(await seen(second)).toEqual([]);
    expect(await told(first)).toBe(0);
    expect(await told(second)).toBe(0);
    await expect(access(first, 0)).rejects.toMatchObject({ status: 409 });

    expect((await accept(a, await id(1))).status).toBe(200);
    // Everyone has answered, but rounds are still open.
    const scope = { cycleId: w.cycle.id, departmentId: w.department.id };
    await advanceExpired(scope);
    expect(await seen(first)).toEqual([]);
    expect(await told(first)).toBe(0);

    await db.round.updateMany({ where: { cycleId: w.cycle.id }, data: { deadline: new Date(Date.now() - 1000) } });
    await advanceExpired(scope);
    await advanceExpired(scope);
    expect(await seen(first)).toEqual(["accepted"]);
    expect(await seen(second)).toEqual(["rejected", "accepted"]);
    expect(await told(first)).toBe(1);
    expect(await told(second)).toBe(1);
    await expect(access(first, 0)).resolves.toBeTruthy();

    // A later change does not hide the batch again.
    expect((await call(remove, a, { teamId: w.teams[0] })).status).toBe(200);
    expect(await seen(second)).toEqual(["rejected", "accepted"]);
  });

  it("withdrawing shows nothing; ending allocation shows the mentor at once", async () => {
    const w = await setup({ teams: 2, mentors: 2 });
    const [a, b] = w.mentors;
    const [first, second] = w.students;
    await ranks(first, a, b);
    await ranks(second, b, a);
    await call(start, w.admin);
    expect((await accept(a, (await open(w.teams[0]))!.id)).status).toBe(200);
    const seen = async () => (await findTeam(await viewerOf(first)))!.requests.map((r) => r.status);
    const told = () => db.notification.count({ where: { userId: first.id, text: `${a.name} is your mentor` } });

    expect((await call(reset, w.admin, { mode: "withdraw" })).status).toBe(200);
    expect(await seen()).toEqual([]);
    expect((await call(start, w.admin)).status).toBe(200);
    expect(await seen()).toEqual([]);

    expect((await call(reset, first, { mode: "end" })).status).toBe(403);
    expect((await call(reset, w.admin, { mode: "end" })).status).toBe(200);
    expect((await call(reset, w.admin, { mode: "end" })).status).toBe(409);
    expect(await seen()).toEqual(["accepted"]);
    expect(await told()).toBe(1);
    expect(await open(w.teams[1])).toBeNull();
  });
});
