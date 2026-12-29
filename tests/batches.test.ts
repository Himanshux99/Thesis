import { describe, expect, it } from "vitest";
import { POST as cycles } from "@/app/api/admin/cycles/route";
import { POST as sendChat } from "@/app/api/chat/send/route";
import { POST as decideTopic } from "@/app/api/topics/[id]/decision/route";
import { POST as createTeam } from "@/app/api/teams/route";
import { POST as ownDetails } from "@/app/api/student/details/route";
import { db } from "@/lib/db";
import { advanceExpired, listMentors } from "@/modules/allocation";
import { getViewer } from "@/modules/auth/guard";
import { allMarks } from "@/modules/reviews";
import { signUp } from "@/modules/users/signup";
import { listUnteamed } from "@/modules/teams/admin";
import { call, cookieFor, newTeam, type User } from "./http";
import { createWorld } from "./world";

const viewerIn = async (user: User, batch?: string) =>
  getViewer(new Headers({ cookie: [await cookieFor(user), batch && `batch=${batch}`].filter(Boolean).join("; ") }));

describe("batches", () => {
  it("switches only between batches the person may see, and refuses a stale tab", async () => {
    const w = await createWorld({ students: 1, mentors: 1 });
    const other = await createWorld();
    const admin = await w.addAdmin();
    expect((await call(cycles, admin, { name: "Fourth year" })).status).toBe(201);
    const fourth = await db.cycle.findFirstOrThrow({ where: { departmentId: w.department.id, name: "Fourth year" } });

    expect((await viewerIn(admin, fourth.id)).scope.cycleId).toBe(fourth.id);
    expect((await viewerIn(admin, other.cycle.id)).scope.cycleId).not.toBe(other.cycle.id);
    // Not published there, so neither a mentor nor a student can pick it.
    expect((await viewerIn(w.mentors[0], fourth.id)).scope.cycleId).toBe(w.cycle.id);
    expect((await viewerIn(w.students[0], fourth.id)).scope.cycleId).toBe(w.cycle.id);
    await db.cycleMentor.create({ data: { cycleId: fourth.id, mentorId: w.mentors[0].id } });
    expect((await viewerIn(w.mentors[0], fourth.id)).scope.cycleId).toBe(fourth.id);

    const headers = { "content-type": "application/json", cookie: await cookieFor(w.students[0]), "x-batch": fourth.id };
    const stale = await createTeam(new Request("http://localhost:3000/api", { method: "POST", headers, body: "{}" }));
    expect((await stale.json()).error).toBe("You switched batches. Reload the page");

    // With two open batches, sign-up has to say which.
    const account = { name: "New", email: `new.${w.department.code}@vit.edu.in`.toLowerCase(), password: "password-123", departmentId: w.department.id, branch: "IT", division: "A", rollNumber: "N1" };
    await expect(signUp(account)).rejects.toThrow("Choose your batch");
    await expect(signUp({ ...account, cycleId: other.cycle.id })).rejects.toThrow("Choose your batch");
    await signUp({ ...account, cycleId: fourth.id });
  });

  it("keeps branches and divisions per batch, copied into a new one", async () => {
    const w = await createWorld();
    const admin = await w.addAdmin();
    expect((await call(cycles, admin, { name: "Fourth year" })).status).toBe(201);
    const fourth = await db.cycle.findFirstOrThrow({ where: { departmentId: w.department.id, name: "Fourth year" } });
    expect(fourth.divisions).toEqual({ IT: ["A"] });
    await db.cycle.update({ where: { id: fourth.id }, data: { divisions: { CS: ["B"] } } });

    const account = { name: "New", email: `cs.${w.department.code}@vit.edu.in`.toLowerCase(), password: "password-123", departmentId: w.department.id, branch: "CS", division: "B", rollNumber: "C1" };
    await expect(signUp({ ...account, cycleId: w.cycle.id })).rejects.toThrow("from the list");
    await expect(signUp({ ...account, branch: "IT", division: "A", cycleId: fourth.id })).rejects.toThrow("from the list");
    await signUp({ ...account, cycleId: fourth.id });
    expect(await db.user.findUnique({ where: { email: account.email } })).toMatchObject({ branch: "CS", division: "B" });
  });

  // A second open batch beside the world's, with the same mentor published in it.
  async function secondBatch(w: Awaited<ReturnType<typeof createWorld>>) {
    const cycle = await db.cycle.create({ data: { name: "Fourth year", departmentId: w.department.id } });
    await db.cycleMentor.createMany({ data: w.mentors.map((m) => ({ cycleId: cycle.id, mentorId: m.id })) });
    return cycle;
  }

  it("counts a mentor's capacity per batch, and a closed batch stands still", async () => {
    const w = await createWorld({ students: 1, mentors: 1 });
    const admin = await w.addAdmin();
    const fourth = await secondBatch(w);
    const [mentor] = w.mentors;
    const team = await newTeam(w.students[0]);
    const scope = { cycleId: w.cycle.id, departmentId: w.department.id };
    await db.allocationRequest.create({ data: { teamId: team.id, mentorId: mentor.id, status: "accepted", ...scope } });
    expect((await listMentors(await viewerIn(admin, w.cycle.id)))[0].taken).toBe(1);
    expect((await listMentors(await viewerIn(admin, fourth.id)))[0].taken).toBe(0);

    // An overdue request in a closed batch is left alone.
    const yesterday = new Date(Date.now() - 86_400_000);
    await db.allocationRequest.updateMany({ where: { teamId: team.id }, data: { status: "pending" } });
    await db.round.create({ data: { cycleId: w.cycle.id, number: 1, deadline: yesterday } });
    const before = await db.cycle.update({ where: { id: w.cycle.id }, data: { active: false, allocationStartedAt: yesterday } });
    await advanceExpired(scope);
    expect((await db.cycle.findUniqueOrThrow({ where: { id: w.cycle.id } })).updatedAt).toEqual(before.updatedAt);
    expect((await db.allocationRequest.findFirstOrThrow({ where: { teamId: team.id } })).status).toBe("pending");
  });

  it("lets a mentor act on a team outside the selected batch, under that team's batch", async () => {
    const w = await createWorld({ students: 1, mentors: 1 });
    const fourth = await secondBatch(w);
    const [mentor] = w.mentors;
    const [student] = w.students;
    const team = await newTeam(student);
    await db.allocationRequest.create({
      data: { teamId: team.id, mentorId: mentor.id, status: "accepted", cycleId: w.cycle.id, departmentId: w.department.id },
    });
    const topic = await db.topic.create({ data: { teamId: team.id, title: "T", description: "D", links: [] } });

    // The mentor has a closed batch on screen.
    await db.cycle.update({ where: { id: fourth.id }, data: { active: false } });
    const headers = { "content-type": "application/json", cookie: `${await cookieFor(mentor)}; batch=${fourth.id}` };
    const post = (body: object) => new Request("http://localhost:3000/api", { method: "POST", headers, body: JSON.stringify(body) });
    const decided = await decideTopic(post({ decision: "approve", version: 1 }), { params: Promise.resolve({ id: topic.id }) });
    expect(decided.status).toBe(200);
    expect((await db.auditLog.findFirstOrThrow({ where: { actorId: mentor.id, action: "topic.approved" } })).cycleId).toBe(w.cycle.id);
    expect((await sendChat(post({ teamId: team.id, body: "hi" }))).status).toBe(201);

    // Closing the team's own batch still stops them.
    await db.cycle.update({ where: { id: w.cycle.id }, data: { active: false } });
    expect((await call(sendChat, mentor, { teamId: team.id, body: "late" })).body.error).toBe("This batch is closed");
  });

  it("promotes students, keeps the old batch readable and unchanged, and can be all or nothing", async () => {
    const w = await createWorld({ students: 3 });
    const admin = await w.addAdmin();
    const [leader, member, loner] = w.students;
    await db.user.update({ where: { id: leader.id }, data: { rollNumber: "T1" } });
    const team = await newTeam(leader, member);
    const review = await db.review.create({ data: { teamId: team.id, number: 1, status: "completed" } });
    await db.mark.create({ data: { reviewId: review.id, userId: leader.id, marks: { Code: 9 } } });
    expect((await call(cycles, admin, { name: "Fourth year" })).status).toBe(201);
    const fourth = await db.cycle.findFirstOrThrow({ where: { departmentId: w.department.id, name: "Fourth year" } });
    const move = { from: w.cycle.id, to: fourth.id };

    // Someone in the target already has the roll number: nobody moves and the batch stays open.
    const account = { name: "Lateral", email: `lateral.${w.department.code}@vit.edu.in`.toLowerCase(), password: "password-123", departmentId: w.department.id, branch: "IT", division: "A", rollNumber: "T1", cycleId: fourth.id };
    await signUp(account);
    expect((await call(cycles, admin, move)).status).toBe(409);
    expect(await db.user.count({ where: { cycleId: w.cycle.id } })).toBe(3);
    expect((await db.cycle.findUniqueOrThrow({ where: { id: w.cycle.id } })).active).toBe(true);
    await db.user.update({ where: { email: account.email }, data: { rollNumber: "L1" } });

    expect((await call(ownDetails, leader, { branch: "IT", division: "A", rollNumber: "T9" })).status).toBe(409); // not promoted yet
    expect((await call(cycles, admin, move)).status).toBe(200);
    expect((await call(ownDetails, leader, { branch: "IT", division: "a", rollNumber: "f1" })).status).toBe(200);

    // The old batch keeps the old roll number and the unteamed student.
    const before = await viewerIn(admin, w.cycle.id);
    const old = await allMarks(before);
    expect(old.teams[0].members.map((m) => m.user.rollNumber)).toContain("T1");
    expect(old.teams[0].reviews[0].marks[0].marks).toEqual({ Code: 9 });
    expect((await listUnteamed(before)).map((s) => s.id)).toEqual([loner.id]);

    // The student can look back but not write, and starts afresh in the new batch.
    expect((await viewerIn(leader)).scope.cycleId).toBe(fourth.id);
    const past = await viewerIn(leader, w.cycle.id);
    expect([past.scope.cycleId, past.readOnly]).toEqual([w.cycle.id, true]);
    // Reopening the old batch does not let a promoted student write in it.
    expect((await call(cycles, admin, { reopen: w.cycle.id })).status).toBe(200);
    expect((await viewerIn(leader, w.cycle.id)).readOnly).toBe(true);
    expect((await call(createTeam, leader)).status).toBe(201);
    expect(await db.teamMember.count({ where: { teamId: team.id } })).toBe(2);
  });
});
