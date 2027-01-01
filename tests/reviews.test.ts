// The checks of M13 (review forms) to M16.
import { beforeAll, describe, expect, it } from "vitest";
import { POST as decideExtension } from "@/app/api/admin/extensions/[id]/route";
import { POST as marking } from "@/app/api/admin/marking/route";
import { POST as form } from "@/app/api/admin/topic-form/route";
import { POST as sendChat } from "@/app/api/chat/send/route";
import { POST as startUpload } from "@/app/api/files/route";
import { POST as entry } from "@/app/api/reviews/entry/route";
import { POST as evaluate } from "@/app/api/reviews/evaluate/route";
import { POST as reject } from "@/app/api/reviews/reject/route";
import { POST as submit } from "@/app/api/reviews/submit/route";
import { POST as askExtension } from "@/app/api/topics/extension/route";
import { POST as newCycle } from "@/app/api/admin/cycles/route";
import { db } from "@/lib/db";
import { toInput } from "@/lib/time";
import { getViewer } from "@/modules/auth/guard";
import { fileUrl } from "@/modules/files";
import { allMarks, reviewPage } from "@/modules/reviews";
import { call, cookieFor, type User } from "./http";
import { createWorld } from "./world";

const viewerOf = async (user: User) => getViewer(new Headers({ cookie: await cookieFor(user) }));

describe("reviews", () => {
  let leader: User, member: User, mentor: User, stranger: User, admin: User;
  let teamId: string, cycleId: string;
  const on = (number: number, extra: object = {}) => ({ teamId, number, ...extra });
  const marksFor = (each: number) => ({
    members: [leader.id, member.id],
    categories: ["Progress of implementation", "Individual contribution", "Paper publication status"],
    marks: Array(6).fill(String(each)),
    completion: 70,
  });
  const release = (name: string, deadline = "") => call(form, admin, { form: name, open: "yes", deadline });

  beforeAll(async () => {
    const w = await createWorld({ students: 3, mentors: 2 });
    admin = await w.addAdmin();
    [leader, member] = w.students;
    [mentor, stranger] = w.mentors;
    cycleId = w.cycle.id;
    const scope = { cycleId, departmentId: w.department.id };
    const team = await db.team.create({
      data: {
        ...scope,
        code: w.department.code.slice(2),
        leaderId: leader.id,
        lockedAt: new Date(),
        members: { create: [leader, member].map((s) => ({ userId: s.id, ...scope })) },
      },
    });
    teamId = team.id;
    await db.allocationRequest.create({ data: { ...scope, teamId, mentorId: mentor.id, status: "accepted" } });
  });

  it("opens only when released, with an approved topic and the signed form", async () => {
    const write = () => call(entry, leader, on(1, { userId: leader.id, text: "Built it" }));
    expect((await write()).body.error).toContain("not been released");
    expect((await release("review1")).status).toBe(200);
    expect((await write()).body.error).toContain("topic");
    await db.topic.create({ data: { teamId, title: "T", description: "D", status: "approved" } });
    expect((await write()).body.error).toContain("signed");
    await db.upload.create({ data: { teamId, key: `${teamId}/signed`, name: "s.pdf", type: "application/pdf", size: 4, ready: true } });
    expect((await write()).status).toBe(200);
  });

  it("only the leader edits others and submits, with every entry and the percentage", async () => {
    expect((await call(entry, member, on(1, { userId: leader.id, text: "x" }))).status).toBe(403);
    expect((await call(entry, mentor, on(1, { userId: leader.id, text: "x" }))).status).toBe(403);
    expect((await call(submit, leader, on(1, { completion: 60 }))).body.error).toContain("Every member");
    expect((await call(entry, member, on(1, { userId: member.id, text: "word ".repeat(251) }))).status).toBe(400);
    expect((await call(entry, member, on(1, { userId: member.id, text: "Tested it" }))).status).toBe(200);
    expect((await call(submit, member, on(1, { completion: 60 }))).status).toBe(403);
    expect((await call(submit, leader, on(1))).status).toBe(400);
    expect((await call(submit, leader, on(1, { completion: 101 }))).status).toBe(400);
    expect((await call(submit, leader, on(1, { completion: 60 }))).status).toBe(200);
    expect((await call(entry, member, on(1, { userId: member.id, text: "better" }))).status).toBe(200); // until it is completed
  });

  it("the mentor sends it back with a reason, then accepts with marks in range", async () => {
    expect((await call(evaluate, stranger, on(1, marksFor(1)))).status).toBe(404);
    expect((await call(evaluate, leader, on(1, marksFor(1)))).status).toBe(403);
    expect((await call(reject, mentor, on(1, { reason: "More detail" }))).status).toBe(200);
    expect((await call(evaluate, mentor, on(1, marksFor(1)))).status).toBe(409);
    expect((await call(submit, leader, on(1, { completion: 65 }))).status).toBe(200);
    // Resubmitted, the mentor still has what they asked for.
    const resubmitted = await reviewPage(await viewerOf(mentor), teamId);
    expect(resubmitted.reviews[0].sentBack.map((r) => r.reason)).toEqual(["More detail"]);
    expect(resubmitted.reviews[1].sentBack).toEqual([]);
    expect((await call(evaluate, mentor, on(1, marksFor(6)))).status).toBe(400); // over a maximum of 5
    expect((await call(evaluate, mentor, on(1, { ...marksFor(4), marks: ["1"] }))).status).toBe(409);
    expect((await call(evaluate, mentor, on(1, marksFor(4)))).status).toBe(200);
    expect((await call(submit, leader, on(1, { completion: 99 }))).status).toBe(409); // cannot be resubmitted
    expect((await db.review.findFirstOrThrow({ where: { teamId } })).completion).toBe(70);
    expect((await call(evaluate, mentor, on(1, marksFor(5)))).status).toBe(200); // a correction
    expect(await db.auditLog.count({ where: { cycleId, action: "review.evaluated" } })).toBe(2);
    expect((await call(marking, admin, { review: "1", categories: "New: 25" })).status).toBe(409);
  });

  it("marks are seen by the team, its mentor and the admin only", async () => {
    for (const user of [leader, member, mentor]) {
      const page = await reviewPage(await viewerOf(user), teamId);
      expect(page.reviews[0].data?.marks).toHaveLength(2);
    }
    await expect(reviewPage(await viewerOf(stranger), teamId)).rejects.toThrow("Team not found");
    const { teams } = await allMarks(await viewerOf(admin));
    expect(teams[0].reviews[0].marks).toHaveLength(2);
  });

  it("Review 2 follows Review 1, locks at its deadline, and reopens by extension", async () => {
    await release("review2", toInput(new Date(Date.now() + 86_400_000)));
    await db.formWindow.update({ where: { cycleId_form: { cycleId, form: "review2" } }, data: { deadline: new Date(Date.now() - 1000) } });
    const write = () => call(entry, leader, on(2, { userId: leader.id, text: "Finished" }));
    expect((await write()).body.error).toContain("deadline");
    expect((await call(askExtension, leader, { teamId, form: "review2", reason: "Ill" })).status).toBe(200);
    const { id } = await db.formExtension.findFirstOrThrow({ where: { teamId } });
    const deadline = toInput(new Date(Date.now() + 86_400_000));
    expect((await call(decideExtension, admin, { decision: "approve", deadline }, id)).status).toBe(200);
    expect((await write()).status).toBe(200);
    await db.review.update({ where: { teamId_number: { teamId, number: 1 } }, data: { status: "submitted" } });
    expect((await write()).body.error).toBe("Review 1 is not completed yet");
    await db.review.update({ where: { teamId_number: { teamId, number: 1 } }, data: { status: "completed" } });
  });

  it("review files never replace the signed form, and another department's admin cannot read them", async () => {
    process.env.R2_ENDPOINT = "http://localhost:1";
    process.env.R2_BUCKET = process.env.R2_ACCESS_KEY_ID = process.env.R2_SECRET_ACCESS_KEY = "test";
    const contribution = await db.contribution.findFirstOrThrow({ where: { userId: leader.id, review: { teamId, number: 2 } } });
    const file = { teamId, topicId: null, contributionId: contribution.id, name: "a.pdf", type: "application/pdf", size: 4 };
    expect((await call(startUpload, member, file)).status).toBe(403);
    const started = await call(startUpload, leader, file);
    expect(started.status).toBe(201);
    await db.upload.update({ where: { id: started.body.id }, data: { ready: true } });
    const elsewhere = await (await createWorld()).addAdmin();
    await expect(fileUrl(await viewerOf(elsewhere), started.body.id)).rejects.toThrow("not found");
    expect(await db.upload.count({ where: { teamId, topicId: null, contributionId: null } })).toBe(1);
  });

  it("after the batch closes the mentor can still read, and nobody can write", async () => {
    expect((await call(sendChat, mentor, { teamId, body: "Well done" })).status).toBe(201);
    const { cycleId } = await db.team.findUniqueOrThrow({ where: { id: teamId } });
    expect((await call(newCycle, admin, { close: cycleId })).status).toBe(200);
    expect((await reviewPage(await viewerOf(mentor), teamId)).reviews).toHaveLength(3);
    expect((await call(sendChat, mentor, { teamId, body: "late" })).body.error).toBe("This batch is closed");
    expect((await call(sendChat, leader, { teamId, body: "late" })).body.error).toBe("This batch is closed");
  });
});
