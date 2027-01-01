// The checks of M2 to M5, M8 and M9.
import { describe, expect, it, vi } from "vitest";
import { POST as divisions } from "@/app/api/admin/divisions/route";
import { POST as cycleSettings } from "@/app/api/admin/cycle-settings/route";
import { POST as newCycle } from "@/app/api/admin/cycles/route";
import { POST as lists } from "@/app/api/admin/lists/route";
import { POST as marking } from "@/app/api/admin/marking/route";
import { POST as match } from "@/app/api/admin/match/route";
import { POST as entry } from "@/app/api/reviews/entry/route";
import { POST as submit } from "@/app/api/reviews/submit/route";
import { POST as reject } from "@/app/api/reviews/reject/route";
import { POST as evaluate } from "@/app/api/reviews/evaluate/route";
import { POST as askExtension } from "@/app/api/topics/extension/route";
import { POST as invite } from "@/app/api/teams/invites/route";
import { POST as saveSettings } from "@/app/api/admin/settings/route";
import { POST as start } from "@/app/api/admin/start/route";
import { POST as adminTeams } from "@/app/api/admin/teams/route";
import { POST as createMentor } from "@/app/api/admin/users/route";
import { POST as manageUser } from "@/app/api/admin/users/[id]/route";
import { GET as cron } from "@/app/api/cron/daily/route";
import { GET as ready } from "@/app/api/health/ready/route";
import { POST as accept } from "@/app/api/mentor/requests/[id]/accept/route";
import { POST as readNotices } from "@/app/api/notifications/read/route";
import { POST as subscribe } from "@/app/api/push/subscribe/route";
import { POST as createTeam } from "@/app/api/teams/route";
import { POST as domains } from "@/app/api/teams/domains/route";
import { POST as joinTeam } from "@/app/api/teams/join/route";
import { POST as leaveTeam } from "@/app/api/teams/leave/route";
import { POST as lockTeam } from "@/app/api/teams/lock/route";
import { POST as preferences } from "@/app/api/teams/preferences/route";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { toInput } from "@/lib/time";
import { getViewer } from "@/modules/auth/guard";
import { sendReminders } from "@/modules/notifications/reminders";
import { listUnteamed } from "@/modules/teams/admin";
import { call, cookieFor, newTeam, type User } from "./http";
import { createWorld, PASSWORD } from "./world";

const day = (n: number) => toInput(new Date(Date.now() + n * 86_400_000));
const viewerOf = async (user: User) => getViewer(new Headers({ cookie: await cookieFor(user) }));
const signIn = async (email: string, password: string) =>
  (await auth.api.signInEmail({ body: { email, password }, asResponse: true })).status;
const notices = async (user: User) => (await db.notification.findMany({ where: { userId: user.id } })).map((n) => n.text);

describe("M2: accounts and roles", () => {
  it("creates, disables and resets; a disabled mentor cannot log in", async () => {
    const w = await createWorld();
    const admin = await w.addAdmin();
    const email = `m.${w.department.code}@vit.edu.in`.toLowerCase();
    const mentor = { name: "New mentor", email, password: PASSWORD };
    expect((await call(createMentor, admin, { ...mentor, email: "m@gmail.com" })).status).toBe(400);
    expect((await call(createMentor, admin, mentor)).status).toBe(201);
    expect((await call(createMentor, admin, mentor)).status).toBe(409);
    const { id } = await db.user.findUniqueOrThrow({ where: { email } });

    const session = { id, email };
    await cookieFor(session);
    expect((await call(manageUser, admin, { action: "disable" }, id)).status).toBe(200);
    expect(await signIn(email, PASSWORD)).toBe(403);
    expect((await call(readNotices, session)).status).toBe(401); // the open session is gone too
    expect((await call(manageUser, admin, { action: "disable" }, admin.id)).status).toBe(409);

    expect((await call(manageUser, admin, { action: "enable" }, id)).status).toBe(200);
    expect((await call(manageUser, admin, { action: "password", password: "brand-new-pass" }, id)).status).toBe(200);
    expect(await signIn(email, PASSWORD)).toBe(401);
    expect(await signIn(email, "brand-new-pass")).toBe(200);
  });

  it("an admin who also mentors can accept teams", async () => {
    const w = await createWorld({ students: 1 });
    const admin = await w.addAdmin();
    expect((await call(manageUser, admin, { action: "addMentor" }, admin.id)).status).toBe(200);
    expect((await call(adminTeams, admin, { students: [w.students[0].id] })).status).toBe(201);
    const team = await db.team.findFirstOrThrow({ where: { cycleId: w.cycle.id } });
    expect((await call(match, admin, { teamId: team.id, mentorId: admin.id })).status).toBe(200);
    expect((await call(manageUser, admin, { action: "removeMentor" }, admin.id)).status).toBe(409); // has a team
  });

  it("every admin API refuses other roles and other departments", async () => {
    const w = await createWorld({ students: 1, mentors: 1 });
    const other = await createWorld({ students: 1, mentors: 1 });
    const admin = await w.addAdmin();
    const [student] = w.students;
    const [mentor] = w.mentors;
    for (const route of [newCycle, cycleSettings, lists, marking, createMentor, manageUser, adminTeams]) {
      expect((await call(route, null)).status).toBe(401);
      expect((await call(route, student)).status).toBe(403);
      expect((await call(route, mentor)).status).toBe(403);
    }
    expect((await call(manageUser, admin, { action: "disable" }, other.mentors[0].id)).status).toBe(404);
    expect((await call(manageUser, admin, { action: "password", password: "12345678" }, other.students[0].id)).status).toBe(404);
    expect((await call(adminTeams, admin, { students: [other.students[0].id] })).status).toBe(409);
    const theirs = await db.domain.create({ data: { cycleId: other.cycle.id, name: "Theirs" } });
    expect((await call(lists, admin, { list: "domain", action: "remove", value: theirs.id })).status).toBe(404);
  });
});

describe("M3: cycle settings", () => {
  it("audits changes and keeps two cycles apart", async () => {
    const w = await createWorld({ students: 2 });
    const admin = await w.addAdmin();
    const [student, loner] = w.students;
    await newTeam(student);
    expect((await call(lists, admin, { list: "domain", action: "add", value: "Web" })).status).toBe(200);
    expect((await call(lists, admin, { list: "domain", action: "add", value: "Web" })).status).toBe(409);
    expect((await call(divisions, admin, { table: JSON.stringify({ IT: ["a", "b"] }) })).status).toBe(200);
    expect((await call(cycleSettings, admin, { formationDeadline: day(-1), minDomains: 0 })).status).toBe(400);
    expect((await call(cycleSettings, admin, { formationDeadline: "", minDomains: 5 })).status).toBe(400);
    expect((await call(cycleSettings, admin, { formationDeadline: day(3), minDomains: 1 })).status).toBe(200);
    expect((await call(marking, admin, { review: "1", categories: "Code: 20\nTalk: 5" })).status).toBe(200);
    expect((await call(marking, admin, { review: "1", categories: "Code" })).status).toBe(400);
    expect((await call(newCycle, admin, { name: "2027-28" })).status).toBe(201);
    expect((await call(newCycle, admin, { name: "2027-28" })).status).toBe(409);

    const actions = (await db.auditLog.findMany({ where: { actorId: admin.id } })).map((a) => a.action);
    expect(actions.sort()).toEqual(["cycle.created", "cycle.saved", "divisions.saved", "domain.add", "marking.saved"]);
    // The new batch runs beside the old one.
    expect(await db.cycle.count({ where: { departmentId: w.department.id, active: true } })).toBe(2);
    expect((await call(newCycle, admin, { close: w.cycle.id })).status).toBe(200);
    expect((await call(leaveTeam, loner)).body.error).toBe("This batch is closed");
    // Only this department's admin can reopen it.
    const outsider = await (await createWorld()).addAdmin();
    expect((await call(newCycle, outsider, { reopen: w.cycle.id })).status).toBe(404);
    expect((await call(newCycle, admin, { reopen: w.cycle.id })).status).toBe(200);
    expect((await call(leaveTeam, loner)).body.error).toBe("You are not in a team");
  });
});

describe("M4: team rules", () => {
  it("lock needs the minimum domains, assigns group IDs, and freezes the domains", async () => {
    const w = await createWorld({ students: 2 });
    const [a, b] = w.students;
    const departmentId = w.department.id;
    await db.cycle.update({ where: { id: w.cycle.id }, data: { minDomains: 2 } });
    const ids = [];
    for (const name of ["Web", "AI", "IoT"]) ids.push((await db.domain.create({ data: { cycleId: w.cycle.id, name } })).id);
    await newTeam(a);
    await newTeam(b);
    await call(domains, a, { domainIds: ids.slice(0, 1) });
    expect((await call(lockTeam, a)).status).toBe(409);
    expect((await call(domains, a, { domainIds: ["nope"] })).status).toBe(404);
    expect((await call(domains, a, { domainIds: ids.slice(0, 2) })).status).toBe(200);
    expect((await call(domains, b, { domainIds: ids })).status).toBe(200);
    expect((await Promise.all([call(lockTeam, a), call(lockTeam, b)])).map((r) => r.status)).toEqual([200, 200]);
    const groups = await db.team.findMany({ where: { cycleId: w.cycle.id }, select: { groupId: true } });
    expect(groups.map((t) => t.groupId).sort()).toEqual([`${w.department.code}1`, `${w.department.code}2`]);
    expect((await call(domains, a, { domainIds: ids })).status).toBe(409);

    // A team locked without domains must choose the minimum, and the list cannot shrink below it.
    await db.team.update({ where: { cycleId_groupId: { cycleId: w.cycle.id, groupId: `${w.department.code}1` } }, data: { domains: { set: [] } } });
    await db.team.update({ where: { cycleId_groupId: { cycleId: w.cycle.id, groupId: `${w.department.code}2` } }, data: { domains: { set: [] } } });
    expect((await call(domains, a, { domainIds: ids.slice(0, 1) })).status).toBe(409);
    const admin = await w.addAdmin();
    expect((await call(lists, admin, { list: "domain", action: "remove", value: ids[0] })).status).toBe(200);
    expect((await call(lists, admin, { list: "domain", action: "remove", value: ids[1] })).status).toBe(409);
  });
});

describe("M5: formation deadline", () => {
  it("freezes teams, then the admin makes teams from free students only", async () => {
    const w = await createWorld({ students: 5 });
    const admin = await w.addAdmin();
    const [leader, member, c, d, e] = w.students;
    const team = await newTeam(leader, member);
    await db.cycle.update({ where: { id: w.cycle.id }, data: { formationDeadline: new Date(Date.now() - 1000) } });
    expect((await call(createTeam, c)).status).toBe(409);
    expect((await call(joinTeam, c, { code: team.code })).status).toBe(409);
    expect((await call(leaveTeam, member)).status).toBe(409);
    expect((await call(lockTeam, leader)).status).toBe(409);

    const free = await listUnteamed(await viewerOf(admin), "IT A");
    expect(free.map((s) => s.id).sort()).toEqual([c.id, d.id, e.id].sort());
    expect((await call(adminTeams, admin, { teams: [`${c.id},${d.id}`, `${d.id},${e.id}`] })).status).toBe(400);
    expect((await call(adminTeams, admin, { teams: [`${c.id},${member.id}`] })).status).toBe(409);
    expect(await db.team.count({ where: { cycleId: w.cycle.id } })).toBe(1); // nothing half-made
    expect((await call(adminTeams, admin, { teams: [`${c.id},${d.id},${e.id}`] })).status).toBe(201);
    expect(await listUnteamed(await viewerOf(admin))).toEqual([]);
  });
});

describe("M8: notifications", () => {
  it("reaches the right people, sends no email while off, and a failed send undoes nothing", async () => {
    const w = await createWorld({ students: 3 });
    const [a, b, c] = w.students;
    const sent = vi.spyOn(globalThis, "fetch");
    const team = await newTeam(a, b);
    expect(await notices(a)).toEqual([expect.stringContaining("joined your team")]);
    await call(lockTeam, a);
    expect(await notices(b)).toEqual(["Your team is locked"]);
    expect(await notices(c)).toEqual([]);
    expect(sent).not.toHaveBeenCalled();

    vi.stubEnv("EMAIL_ENABLED", "true");
    vi.stubEnv("RESEND_API_KEY", "test");
    vi.stubEnv("EMAIL_FROM", "hub@vit.edu.in");
    sent.mockRejectedValue(new Error("offline"));
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    await newTeam(c);
    expect((await call(lockTeam, c)).status).toBe(200);
    expect(sent).toHaveBeenCalled();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    quiet.mockRestore();

    // One at a time, and only your own.
    const [one] = await db.notification.createManyAndReturn({ data: [{ userId: a.id, text: "x" }, { userId: a.id, text: "y" }] });
    const unread = () => db.notification.count({ where: { userId: a.id, readAt: null } });
    const before = await unread();
    await call(readNotices, w.students[1], { id: one.id });
    expect(await unread()).toBe(before);
    expect((await call(readNotices, a, { id: one.id })).status).toBe(200);
    expect(await unread()).toBe(before - 1);

    expect((await call(readNotices, a)).status).toBe(200);
    expect(await db.notification.count({ where: { userId: a.id, readAt: null } })).toBe(0);
    expect((await call(subscribe, a, { endpoint: "https://evil.example/x", p256dh: "k", auth: "a" })).status).toBe(400);
    expect(await db.team.count({ where: { id: team.id, lockedAt: { not: null } } })).toBe(1);
  });

  it("the daily cron needs its secret, and a deadline is announced once", async () => {
    const w = await createWorld({ students: 1 });
    await db.cycle.update({ where: { id: w.cycle.id }, data: { formationDeadline: new Date(Date.now() + 3_600_000) } });
    const run = (auth?: string) => cron(new Request("http://localhost/api/cron/daily", { headers: auth ? { authorization: auth } : {} }));
    expect((await run("Bearer ")).status).toBe(401);
    vi.stubEnv("CRON_SECRET", "s3cret");
    expect((await run("Bearer nope")).status).toBe(401);
    vi.unstubAllEnvs();
    // Called directly: the route walks every active cycle, and the test database has hundreds.
    await sendReminders(w.cycle.id);
    await sendReminders(w.cycle.id);
    expect(await notices(w.students[0])).toHaveLength(1);
  });
});

describe("M9: MVP gate", () => {
  it("20 teams and 6 mentors all end matched through the APIs", async () => {
    expect((await ready()).status).toBe(200);
    const w = await createWorld({ students: 20, mentors: 6 });
    const admin = await w.addAdmin();
    const leaders = w.students;
    expect((await call(adminTeams, admin, { teams: leaders.map((s) => s.id) })).status).toBe(201);
    expect(
      (await call(saveSettings, admin, { capacity: 3, deadlines: [day(1), day(2), day(3)], mentorsToRank: 3, mentorIds: w.mentors.map((m) => m.id) })).status,
    ).toBe(200);
    for (const [i, leader] of leaders.entries()) {
      const mentorIds = [0, 1, 2].map((k) => w.mentors[(i + k) % 6].id);
      expect((await call(preferences, leader, { mentorIds })).status).toBe(200);
    }
    expect((await call(start, admin)).status).toBe(200);
    for (const mentor of w.mentors) {
      const waiting = await db.allocationRequest.findMany({ where: { mentorId: mentor.id, status: "pending" }, take: 3 });
      for (const request of waiting) await call(accept, mentor, {}, request.id);
    }
    const unmatched = await db.team.findMany({ where: { cycleId: w.cycle.id, requests: { none: { status: "accepted" } } } });
    for (const [i, team] of unmatched.entries()) {
      expect((await call(match, admin, { teamId: team.id, mentorId: w.mentors[i % 6].id })).status).toBe(200);
    }
    expect(await db.allocationRequest.count({ where: { cycleId: w.cycle.id, status: "accepted" } })).toBe(20);
    expect(await db.allocationRequest.count({ where: { cycleId: w.cycle.id, status: "pending" } })).toBe(0);
  });
});

describe("M8 and new APIs: every event, and who is refused", () => {
  it("tells the invited student, the mentor, the team and the admin", async () => {
    const w = await createWorld({ students: 2, mentors: 1 });
    const admin = await w.addAdmin();
    const [a, b] = w.students;
    const [mentor] = w.mentors;
    await newTeam(a);
    await call(invite, a, { email: b.email });
    expect(await notices(b)).toEqual([expect.stringContaining("invited")]);
    await call(lockTeam, a);
    const team = await db.team.findFirstOrThrow({ where: { cycleId: w.cycle.id } });
    expect((await call(match, admin, { teamId: team.id, mentorId: mentor.id })).status).toBe(200);
    expect(await notices(a)).toContain(`${mentor.name} is your mentor`);

    await db.formWindow.create({ data: { cycleId: w.cycle.id, form: "topic", open: true, deadline: new Date(Date.now() - 1000) } });
    expect((await call(askExtension, a, { teamId: team.id, reason: "Ill" })).status).toBe(200);
    expect(await notices(admin)).toEqual([expect.stringContaining("asked for more time")]);
    expect(await notices(mentor)).toEqual([]);
  });

  it("refuses the wrong role, the wrong department and no login", async () => {
    const w = await createWorld({ students: 1, mentors: 1 });
    const other = await createWorld({ students: 1, mentors: 1 });
    const scope = { cycleId: w.cycle.id, departmentId: w.department.id };
    const [student] = w.students;
    const team = await db.team.create({
      data: { ...scope, code: w.department.code.slice(2), leaderId: student.id, members: { create: { userId: student.id, ...scope } } },
    });
    await db.allocationRequest.create({ data: { ...scope, teamId: team.id, mentorId: w.mentors[0].id, status: "accepted" } });
    const on = { teamId: team.id, number: 1 };
    const marks = { members: [student.id], categories: ["x"], marks: ["1"], completion: 1 };
    const cases = [
      { route: entry, wrong: w.mentors[0], outsider: other.students[0], body: { ...on, userId: student.id, text: "x" } },
      { route: submit, wrong: w.mentors[0], outsider: other.students[0], body: { ...on, completion: 1 } },
      { route: reject, wrong: student, outsider: other.mentors[0], body: { ...on, reason: "because" } },
      { route: evaluate, wrong: student, outsider: other.mentors[0], body: { ...on, ...marks } },
    ];
    for (const { route, wrong, outsider, body } of cases) {
      expect((await call(route, null, body)).status).toBe(401);
      expect((await call(route, wrong, body)).status).toBe(403);
      expect((await call(route, outsider, body)).status).toBe(404);
    }
    expect((await call(domains, null)).status).toBe(401);
    expect((await call(domains, w.mentors[0])).status).toBe(403);
    expect((await call(readNotices, null)).status).toBe(401);
    expect((await call(subscribe, null)).status).toBe(401);
  });
});
