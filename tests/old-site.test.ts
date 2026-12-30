// What was carried over from the old site: the final review, admin as mentor, removing and resetting matches,
// project files, discussions, meeting links, domains and the export.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { POST as match } from "@/app/api/admin/match/route";
import { POST as lists } from "@/app/api/admin/lists/route";
import { GET as exportCsv } from "@/app/api/admin/export/route";
import { POST as reset } from "@/app/api/admin/reset/route";
import { POST as settings } from "@/app/api/admin/settings/route";
import { POST as start } from "@/app/api/admin/start/route";
import { POST as form } from "@/app/api/admin/topic-form/route";
import { POST as listChat } from "@/app/api/chat/list/route";
import { POST as sendChat } from "@/app/api/chat/send/route";
import { POST as startUpload } from "@/app/api/files/route";
import { POST as finishUpload } from "@/app/api/files/[id]/route";
import { POST as removeFile } from "@/app/api/files/[id]/remove/route";
import { POST as acceptRoute } from "@/app/api/mentor/requests/[id]/accept/route";
import { POST as rejectRoute } from "@/app/api/mentor/requests/[id]/reject/route";
import { POST as remove } from "@/app/api/mentor/remove/route";
import { POST as entry } from "@/app/api/reviews/entry/route";
import { POST as evaluate } from "@/app/api/reviews/evaluate/route";
import { POST as feedback } from "@/app/api/reviews/feedback/route";
import { POST as submit } from "@/app/api/reviews/submit/route";
import { POST as meet } from "@/app/api/teams/meet/route";
import { db } from "@/lib/db";
import { toInput } from "@/lib/time";
import { getViewer } from "@/modules/auth/guard";
import { reviewPage } from "@/modules/reviews";
import { markingOf } from "@/modules/reviews/marking";
import { fakeStorageEnv, startFakeStorage } from "./fake-storage";
import { call, cookieFor, newTeam, type User } from "./http";
import { createWorld } from "./world";

const PORT = 3197;
fakeStorageEnv(PORT);
let storage: Awaited<ReturnType<typeof startFakeStorage>>;
beforeAll(async () => void (storage = await startFakeStorage(PORT)));
afterAll(() => storage.close());

const inDays = (n: number) => toInput(new Date(Date.now() + n * 86_400_000));
const open = (teamId: string) => db.allocationRequest.findFirst({ where: { teamId, status: { in: ["pending", "accepted"] } } });
const viewerOf = async (user: User) => getViewer(new Headers({ cookie: await cookieFor(user) }));

// A locked team of two that ranked both mentors, with allocation not started.
async function setup() {
  const w = await createWorld({ students: 2, mentors: 2 });
  const admin = await w.addAdmin();
  const [leader, member] = w.students;
  const [first, second] = w.mentors;
  const { id: teamId } = await newTeam(leader, member);
  await db.team.update({ where: { id: teamId }, data: { lockedAt: new Date(), approvedAt: new Date() } });
  await db.mentorPreference.createMany({ data: [first, second].map((m, i) => ({ teamId, mentorId: m.id, rank: i + 1 })) });
  const rounds = { capacity: "3", mentorsToRank: "2", mentorIds: [first.id, second.id], deadlines: [inDays(1), inDays(2), inDays(3)] };
  expect((await call(settings, admin, rounds)).status).toBe(200);
  const stranger = await (await createWorld()).addAdmin();
  return { ...w, admin, stranger, leader, member, first, second, teamId };
}

describe("matching", () => {
  it("lets the admin answer for a mentor, removes a team to its next choice, and resets the form", async () => {
    const t = await setup();
    expect((await call(start, t.admin)).status).toBe(200);
    const asked = (await open(t.teamId))!;
    expect((await call(rejectRoute, t.stranger, {}, asked.id)).status).toBe(404);
    expect((await call(rejectRoute, t.leader, {}, asked.id)).status).toBe(403);
    expect((await call(rejectRoute, t.admin, {}, asked.id)).status).toBe(200);
    const next = (await open(t.teamId))!;
    expect(next).toMatchObject({ mentorId: t.second.id, status: "pending" });
    expect((await call(acceptRoute, t.admin, {}, next.id)).status).toBe(200);
    expect(await open(t.teamId)).toMatchObject({ mentorId: t.second.id, status: "accepted" });

    // Only its own mentor or the admin may remove it. The last choice leaves nobody to ask.
    expect((await call(remove, t.first, { teamId: t.teamId })).status).toBe(404);
    expect((await call(remove, t.leader, { teamId: t.teamId })).status).toBe(403);
    expect((await call(remove, t.second, { teamId: t.teamId })).status).toBe(200);
    expect(await open(t.teamId)).toBeNull();

    expect((await call(reset, t.leader, { mode: "delete" })).status).toBe(403);
    expect((await call(reset, t.admin, { mode: "withdraw" })).status).toBe(200);
    expect((await call(reset, t.admin, { mode: "withdraw" })).status).toBe(409);
    expect(await db.mentorPreference.count({ where: { teamId: t.teamId } })).toBe(2);

    // A match made by hand has no rank, so removing it waits for manual matching.
    expect((await call(match, t.admin, { teamId: t.teamId, mentorId: t.first.id })).status).toBe(200);
    expect((await call(start, t.admin)).status).toBe(200);
    expect(await db.allocationRequest.count({ where: { teamId: t.teamId, status: { in: ["pending", "accepted"] } } })).toBe(1);
    // A withdraw keeps the match, and starting again leaves that team alone.
    expect((await call(reset, t.admin, { mode: "withdraw" })).status).toBe(200);
    expect((await call(start, t.admin)).status).toBe(200);
    expect(await db.allocationRequest.count({ where: { teamId: t.teamId, status: { in: ["pending", "accepted"] } } })).toBe(1);
    expect(await open(t.teamId)).toMatchObject({ mentorId: t.first.id, status: "accepted" });
    expect((await call(remove, t.first, { teamId: t.teamId })).status).toBe(200);
    expect(await open(t.teamId)).toBeNull();

    // It can be started again, and removing a first choice moves to the second.
    expect((await call(reset, t.admin, { mode: "withdraw" })).status).toBe(200);
    expect((await call(start, t.admin)).status).toBe(200);
    expect((await call(acceptRoute, t.first, {}, (await open(t.teamId))!.id)).status).toBe(200);
    expect((await call(remove, t.admin, { teamId: t.teamId })).status).toBe(200);
    expect(await open(t.teamId)).toMatchObject({ mentorId: t.second.id, status: "pending" });

    expect((await call(reset, t.admin, { mode: "delete" })).status).toBe(200);
    expect(await open(t.teamId)).toBeNull();
    expect(await db.mentorPreference.count({ where: { teamId: t.teamId } })).toBe(0);
  }, 300_000);
});

describe("team work", () => {
  it("keeps project files apart from the signed form, separates discussions and runs the final review", async () => {
    const t = await setup();
    const scope = { cycleId: t.cycle.id, departmentId: t.department.id };
    await db.allocationRequest.create({ data: { ...scope, teamId: t.teamId, mentorId: t.first.id, status: "accepted" } });
    const topic = await db.topic.create({ data: { teamId: t.teamId, title: "=Robot", description: "d", status: "approved" } });

    const zip = { teamId: t.teamId, topicId: null, name: "code.zip", type: "application/zip", size: 4 };
    expect((await call(startUpload, t.leader, zip)).status).toBe(400); // would be the signed form
    expect((await call(startUpload, t.member, { ...zip, project: true })).status).toBe(403);
    const file = (await call(startUpload, t.leader, { ...zip, project: true })).body;
    await fetch(file.url, { method: "PUT", headers: { "content-type": zip.type }, body: "PK12" });
    expect((await call(finishUpload, t.leader, {}, file.id)).status).toBe(200);

    // A project file does not stand in for the signed form.
    for (const number of [1, 2, 3]) await call(form, t.admin, { form: `review${number}`, open: "yes", deadline: "" });
    const write = (number: number) => call(entry, t.leader, { teamId: t.teamId, number, userId: t.leader.id, text: "Did it" });
    expect((await write(1)).body.error).toContain("signed approval form");
    expect((await call(removeFile, t.member, {}, file.id)).status).toBe(403);
    expect((await call(removeFile, t.leader, {}, file.id)).status).toBe(200);
    await db.upload.create({ data: { teamId: t.teamId, key: `${t.teamId}/signed`, name: "s.pdf", type: "application/pdf", size: 4, ready: true } });

    // One chat per team: a message saved under an old per-topic discussion shows in it too.
    await db.message.create({ data: { teamId: t.teamId, senderId: t.member.id, body: "About the topic", thread: "topic:old" } });
    expect((await call(sendChat, t.member, { teamId: t.teamId, body: "Hello" })).status).toBe(201);
    expect((await call(listChat, t.first, { teamId: t.teamId })).body.messages).toHaveLength(2);
    expect((await call(listChat, t.admin, { teamId: t.teamId })).body.messages).toHaveLength(2);

    const link = { teamId: t.teamId, url: "https://meet.google.com/abc-defg-hij" };
    expect((await call(meet, t.member, link)).status).toBe(403);
    expect((await call(meet, t.leader, { ...link, url: "javascript:alert(1)" })).status).toBe(400);
    expect((await call(meet, t.leader, link)).status).toBe(200);
    expect((await call(meet, t.second, link)).status).toBe(404); // not this team's mentor
    expect((await call(meet, t.stranger, link)).status).toBe(404);
    expect((await call(meet, t.first, link)).status).toBe(200);
    expect((await call(meet, t.admin, link)).status).toBe(200);
    expect((await call(meet, t.leader, { ...link, number: 1 })).status).toBe(409); // no review yet

    expect((await write(3)).body.error).toContain("Review 2 is not completed");
    expect((await write(1)).status).toBe(200);
    expect((await call(entry, t.member, { teamId: t.teamId, number: 1, userId: t.member.id, text: "Too" })).status).toBe(200);
    const send = () => call(submit, t.leader, { teamId: t.teamId, number: 1, completion: 40 });
    expect((await send()).status).toBe(200);
    expect((await write(1)).status).toBe(200); // still editable until completed
    expect((await send()).status).toBe(200);

    const comment = { teamId: t.teamId, number: 1, feedback: "Add tests" };
    expect((await call(feedback, t.leader, comment)).status).toBe(403);
    expect((await call(feedback, t.second, comment)).status).toBe(404);
    expect((await call(feedback, t.first, comment)).status).toBe(200);
    expect((await call(feedback, t.first, { ...comment, feedback: "Add more tests" })).status).toBe(200);
    const asMentor = await reviewPage(await viewerOf(t.first), t.teamId);
    expect(asMentor.reviews[0].comments.map((c) => c.feedback)).toEqual(["Add tests", "Add more tests"]);

    // The admin marks it for the mentor.
    const names = markingOf({ marking: null })["1"].map((c) => c.name);
    const marks = { teamId: t.teamId, number: 1, members: [t.leader.id, t.member.id], categories: names, marks: Array(6).fill("4"), completion: 50 };
    expect((await call(evaluate, t.admin, { ...marks, category: "A - Very Good", projectType: "", remarks: "Good start" })).status).toBe(200);
    expect(await db.review.findFirst({ where: { teamId: t.teamId, number: 1 } })).toMatchObject({
      status: "completed",
      feedback: "Add more tests",
      category: "A - Very Good",
      projectType: null,
      remarks: "Good start",
    });

    await db.review.create({ data: { teamId: t.teamId, number: 2, status: "completed" } });
    expect((await write(3)).status).toBe(200);
    const page = await reviewPage(await viewerOf(t.leader), t.teamId);
    expect(page.reviews.map((r) => [r.number, r.categories.length])).toEqual([[1, 3], [2, 5], [3, 5]]);
    // A batch that saved its marking before the final review existed still has categories for it.
    expect(markingOf({ marking: { "1": [], "2": [] } })["3"]).toHaveLength(5);

    const download = async (who: User) => exportCsv(new Request("http://localhost:3000/api", { headers: { cookie: await cookieFor(who) } }));
    expect((await download(t.first)).status).toBe(403);
    const csv = await (await download(t.admin)).text();
    expect(csv).toContain(t.first.name);
    expect(csv).toContain(t.first.email);
    await db.user.update({ where: { id: t.first.id }, data: { disabledAt: new Date() } });
    expect(await (await download(t.admin)).text()).toContain(`${t.first.name} (disabled)`);
    expect(csv).toContain(`"'=Robot"`); // no spreadsheet formulas
    expect(await (await download(t.stranger)).text().catch(() => "")).not.toContain(t.first.name);
  }, 300_000);

  it("renames and deactivates domains without losing what a team chose", async () => {
    const t = await setup();
    const domain = await db.domain.create({ data: { cycleId: t.cycle.id, name: "Web", teams: { connect: { id: t.teamId } } } });
    const change = (who: User, action: string, extra: object = {}) => call(lists, who, { list: "domain", action, value: domain.id, ...extra });
    expect((await change(t.leader, "deactivate")).status).toBe(403);
    expect((await change(t.stranger, "deactivate")).status).toBe(404);
    expect((await change(t.admin, "rename", { name: "Web apps" })).status).toBe(200);
    expect((await change(t.admin, "deactivate")).status).toBe(200);
    expect(await db.domain.findUnique({ where: { id: domain.id }, include: { teams: true } })).toMatchObject({
      name: "Web apps",
      active: false,
      teams: [{ id: t.teamId }],
    });
  });

  it("adds several domains separated by commas, skipping ones already listed", async () => {
    const t = await setup();
    const add = (value: string) => call(lists, t.admin, { list: "domain", action: "add", value });
    expect((await add("IoT")).status).toBe(200);
    expect((await add(" AI, IoT,, Cloud ,AI")).status).toBe(200);
    const names = await db.domain.findMany({ where: { cycleId: t.cycle.id }, orderBy: { name: "asc" } });
    expect(names.map((d) => d.name)).toEqual(["AI", "Cloud", "IoT"]);
    expect((await add("AI,IoT")).status).toBe(409);
    expect((await add(" , ")).status).toBe(400);
    expect((await add("x".repeat(101))).status).toBe(400);
  });
});
