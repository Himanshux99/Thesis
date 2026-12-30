import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { POST as addTopic } from "@/app/api/topics/route";
import { POST as editTopic } from "@/app/api/topics/[id]/route";
import { POST as decide } from "@/app/api/topics/[id]/decision/route";
import { POST as github } from "@/app/api/topics/github/route";
import { POST as saveDraft } from "@/app/api/topics/drafts/route";
import { POST as removeDraft } from "@/app/api/topics/drafts/[id]/remove/route";
import { topicPage } from "@/modules/topics";
import { POST as askExtension } from "@/app/api/topics/extension/route";
import { POST as startUpload } from "@/app/api/files/route";
import { GET as download, POST as finishUpload } from "@/app/api/files/[id]/route";
import { POST as removeFile } from "@/app/api/files/[id]/remove/route";
import { POST as listChat } from "@/app/api/chat/list/route";
import { POST as sendChat } from "@/app/api/chat/send/route";
import { POST as topicForm } from "@/app/api/admin/topic-form/route";
import { POST as decideExtension } from "@/app/api/admin/extensions/[id]/route";
import { db } from "@/lib/db";
import { toInput } from "@/lib/time";
import { fakeStorageEnv, startFakeStorage } from "./fake-storage";
import { call, cookieFor, newTeam, type User } from "./http";
import { createWorld } from "./world";

const PORT = 3198;
fakeStorageEnv(PORT);
let storage: Awaited<ReturnType<typeof startFakeStorage>>;
beforeAll(async () => void (storage = await startFakeStorage(PORT)));
afterAll(() => storage.close());

const inDays = (n: number) => toInput(new Date(Date.now() + n * 86_400_000));
const PDF = "application/pdf";

// A team of two with an accepted mentor, a second mentor who only has a pending request, and an outsider team.
async function setup() {
  const w = await createWorld({ students: 3, mentors: 2 });
  const admin = await w.addAdmin();
  const [leader, member, outsider] = w.students;
  const [mentor, other] = w.mentors;
  const team = await newTeam(leader, member);
  const otherTeam = await newTeam(outsider);
  const scope = { cycleId: w.cycle.id, departmentId: w.department.id };
  await db.allocationRequest.create({ data: { ...scope, teamId: team.id, mentorId: mentor.id, status: "accepted" } });
  await db.allocationRequest.create({ data: { ...scope, teamId: otherTeam.id, mentorId: other.id } });
  return { ...w, admin, leader, member, outsider, mentor, other, teamId: team.id, otherTeamId: otherTeam.id };
}

const open = (admin: User, deadline = "") => call(topicForm, admin, { open: "yes", deadline });
const add = (who: User, teamId: string, title: string) => call(addTopic, who, { teamId, title, description: "d" });
const judge = (mentor: User, id: string, decision: string, version = 1) => call(decide, mentor, { decision, version }, id);
const file = (who: User, teamId: string, topicId: string | null, extra: object = {}) =>
  call(startUpload, who, { teamId, topicId, name: "plan.pdf", type: PDF, size: 4, ...extra });
const put = (url: string, body = "%PDF") => fetch(url, { method: "PUT", headers: { "content-type": PDF }, body });
const get = async (who: User, id: string) => {
  const request = new Request("http://localhost:3000/api", { headers: { cookie: await cookieFor(who) } });
  return download(request, { params: Promise.resolve({ id }) });
};

describe("topics", () => {
  it("keeps a scheduled form closed until its start time", async () => {
    const t = await setup();
    const later = (startsAt: string, deadline = "") => call(topicForm, t.admin, { open: "later", startsAt, deadline });
    expect((await later("")).status).toBe(400);
    expect((await later(inDays(-1))).status).toBe(400);
    expect((await later(inDays(2), inDays(1))).status).toBe(400);
    expect((await later(inDays(1))).status).toBe(200);
    expect((await add(t.leader, t.teamId, "Early")).status).toBe(409);
    await db.formWindow.updateMany({ where: { cycleId: t.cycle.id }, data: { startsAt: new Date(Date.now() - 1000) } });
    expect((await add(t.leader, t.teamId, "On time")).status).toBe(201);
  });

  it("needs a started form and a mentor; edits are logged; the mentor approves exactly one", async () => {
    const t = await setup();
    expect((await add(t.leader, t.teamId, "Early")).status).toBe(409); // not started
    expect((await open(t.leader)).status).toBe(403);
    expect((await open(t.admin)).status).toBe(200);
    expect((await add(t.outsider, t.otherTeamId, "No mentor")).status).toBe(409);
    expect((await add(t.outsider, t.teamId, "Not mine")).status).toBe(404);
    expect((await add(t.mentor, t.teamId, "Mentor")).status).toBe(403);
    const bad = { teamId: t.teamId, title: "x", description: "d", links: "javascript:alert(1)" };
    expect((await call(addTopic, t.leader, bad)).status).toBe(400);

    const half = { teamId: t.teamId, title: "", description: "half", links: "htt" };
    expect((await call(saveDraft, t.outsider, half)).status).toBe(404);
    expect((await call(saveDraft, t.leader, { teamId: t.teamId, title: "", description: "" })).status).toBe(400);
    const draftId = (await call(saveDraft, t.leader, half)).body.id;
    expect((await call(saveDraft, t.member, { ...half, id: draftId, title: "A" })).status).toBe(200);
    const extra = (await call(saveDraft, t.leader, half)).body.id;
    const drafts = async (who: User) => (await topicPage({ user: await db.user.findUniqueOrThrow({ where: { id: who.id } }), scope: { cycleId: t.cycle.id, departmentId: t.department.id }, readOnly: false } as never, t.teamId)).drafts.length;
    expect(await drafts(t.member)).toBe(2);
    expect(await drafts(t.mentor)).toBe(0);
    expect(await db.notification.count({ where: { userId: t.mentor.id } })).toBe(0);
    expect((await call(removeDraft, t.outsider, {}, extra)).status).toBe(404);
    expect((await call(removeDraft, t.member, {}, extra)).status).toBe(200);

    const submit = { teamId: t.teamId, draftId, title: "A", description: "d" };
    const a = (await call(addTopic, t.member, submit)).body.id;
    expect((await call(addTopic, t.leader, submit)).status).toBe(409);
    expect(await drafts(t.member)).toBe(0);
    const b = (await add(t.leader, t.teamId, "B")).body.id;
    const c = (await add(t.leader, t.teamId, "C")).body.id;

    expect((await judge(t.other, a, "approve")).status).toBe(404); // only a pending request
    expect((await judge(t.leader, a, "approve")).status).toBe(403);
    expect((await judge(t.mentor, a, "changes")).status).toBe(400); // must say what to change
    expect((await call(decide, t.mentor, { decision: "changes", version: 1, feedback: "   " }, a)).status).toBe(400);
    expect((await call(decide, t.mentor, { decision: "changes", version: 1, feedback: "Narrow it" }, a)).status).toBe(200);
    const edit = { title: "A2", description: "narrower", links: "https://example.com/x" };
    expect((await call(editTopic, t.outsider, edit, a)).status).toBe(404);
    expect((await call(editTopic, t.leader, edit, a)).status).toBe(200);
    expect(await db.topic.findUnique({ where: { id: a } })).toMatchObject({ status: "pending", version: 2, links: ["https://example.com/x"] });
    const heard = async (who: User) => (await db.notification.findMany({ where: { userId: who.id } })).map((n) => n.text.replace(/^Team \S+ /, "")).sort();
    expect(await heard(t.mentor)).toEqual(["added a topic", "added a topic", "added a topic", "resubmitted a topic"]);
    expect(await heard(t.member)).toContain("Topic form is open");
    expect(await heard(t.outsider)).not.toContain("Topic form is open"); // no mentor yet
    expect((await judge(t.mentor, a, "approve", 1)).status).toBe(409); // changed since the mentor read it

    expect((await judge(t.mentor, c, "reject")).status).toBe(400); // must say why
    expect((await call(decide, t.mentor, { decision: "reject", version: 1, feedback: "Out of scope" }, c)).status).toBe(200);
    expect((await call(editTopic, t.leader, edit, c)).status).toBe(409);

    const link = { teamId: t.teamId, url: "https://github.com/acme/hub" };
    expect((await call(github, t.member, link)).status).toBe(409); // nothing approved yet
    const both = await Promise.all([judge(t.mentor, a, "approve", 2), judge(t.mentor, b, "approve")]);
    expect(both.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(await db.topic.count({ where: { teamId: t.teamId, status: "approved" } })).toBe(1);
    expect((await add(t.leader, t.teamId, "Late")).status).toBe(409);

    expect((await call(github, t.outsider, link)).status).toBe(404);
    const wrong = await call(github, t.member, { ...link, url: "https://evil.example/x" });
    expect(wrong.status).toBe(400);
    expect(JSON.stringify(wrong)).toContain("Enter your repository link");
    expect((await call(github, t.member, link)).status).toBe(200);

    const log = await db.topicEvent.findMany({ where: { topicId: a }, orderBy: { createdAt: "asc" } });
    expect(log.slice(0, 3).map((e) => e.action)).toEqual(["created", "changes_requested", "edited"]);
    expect(log[2].data).toMatchObject({ before: { title: "A" }, after: { title: "A2" } });
    expect(await db.auditLog.count({ where: { cycleId: t.cycle.id, action: "topic.edited" } })).toBe(1);
  }, 300_000);

  it("lets only the mentor undo an approval, until a review is submitted", async () => {
    const t = await setup();
    await open(t.admin);
    const a = (await add(t.leader, t.teamId, "A")).body.id;
    const b = (await add(t.leader, t.teamId, "B")).body.id;
    expect((await judge(t.mentor, a, "undo")).status).toBe(409); // nothing approved
    expect((await judge(t.mentor, a, "approve")).status).toBe(200);
    await db.upload.create({ data: { teamId: t.teamId, key: `${t.teamId}/signed`, name: "form.pdf", type: PDF, size: 4, ready: true } });
    expect((await judge(t.leader, a, "undo")).status).toBe(403);
    expect((await judge(t.other, a, "undo")).status).toBe(404);
    expect((await judge(t.mentor, a, "undo")).status).toBe(200);
    expect(await db.upload.count({ where: { teamId: t.teamId, project: false } })).toBe(0);
    expect((await judge(t.mentor, b, "approve")).status).toBe(200);
    await db.review.create({ data: { teamId: t.teamId, number: 1, status: "submitted" } });
    expect((await judge(t.mentor, b, "undo")).status).toBe(409);
  }, 300_000);

  it("locks at the deadline; an approved extension reopens it for that team only", async () => {
    const t = await setup();
    expect((await open(t.admin, inDays(-1))).status).toBe(400);
    await open(t.admin, inDays(1));
    const ask = { teamId: t.teamId, reason: "Exams" };
    expect((await call(askExtension, t.leader, ask)).status).toBe(409); // still open
    await db.formWindow.update({ where: { cycleId_form: { cycleId: t.cycle.id, form: "topic" } }, data: { deadline: new Date(Date.now() - 1000) } });

    expect((await add(t.leader, t.teamId, "Late")).status).toBe(409);
    expect((await call(askExtension, t.member, ask)).status).toBe(403);
    expect((await call(askExtension, t.leader, ask)).status).toBe(200);
    expect((await call(askExtension, t.leader, ask)).status).toBe(409);

    const { id } = await db.formExtension.findFirstOrThrow({ where: { teamId: t.teamId } });
    const stranger = await (await createWorld()).addAdmin();
    const approval = { decision: "approve", deadline: inDays(2) };
    expect((await call(decideExtension, t.leader, approval, id)).status).toBe(403);
    expect((await call(decideExtension, stranger, approval, id)).status).toBe(404);
    expect((await call(decideExtension, t.admin, { ...approval, deadline: "" }, id)).status).toBe(400);
    expect((await call(decideExtension, t.admin, approval, id)).status).toBe(200);
    expect((await call(decideExtension, t.admin, approval, id)).status).toBe(409);
    expect((await add(t.leader, t.teamId, "In time")).status).toBe(201);

    // Another team with a mentor stays locked.
    await db.allocationRequest.updateMany({ where: { teamId: t.otherTeamId }, data: { status: "accepted" } });
    expect((await add(t.outsider, t.otherTeamId, "Still locked")).status).toBe(409);
    // Stopping the form overrides the extension.
    await call(topicForm, t.admin, { open: "no", deadline: "" });
    expect((await add(t.leader, t.teamId, "Stopped")).status).toBe(409);
  });
});

describe("files and chat", () => {
  it("checks what really arrived, holds five files, and hides them from outsiders", async () => {
    const t = await setup();
    await open(t.admin);
    const topicId = (await add(t.leader, t.teamId, "A")).body.id;

    expect((await file(t.leader, t.teamId, topicId, { type: "image/svg+xml" })).status).toBe(400);
    expect((await file(t.leader, t.teamId, topicId, { size: 10 * 1024 * 1024 + 1 })).status).toBe(400);
    expect((await file(t.outsider, t.teamId, topicId)).status).toBe(404);
    expect((await file(t.leader, t.teamId, null)).status).toBe(409); // signed form before approval

    const first = (await file(t.member, t.teamId, topicId)).body;
    expect((await call(finishUpload, t.member, {}, first.id)).status).toBe(409); // nothing arrived
    await put(first.url);
    expect((await call(finishUpload, t.outsider, {}, first.id)).status).toBe(404);
    expect((await call(finishUpload, t.member, {}, first.id)).status).toBe(200);
    expect(await db.topic.findUnique({ where: { id: topicId } })).toMatchObject({ version: 2 });

    const liar = (await file(t.leader, t.teamId, topicId)).body; // says 4 bytes, sends more
    await put(liar.url, "%PDF and much more");
    expect((await call(finishUpload, t.leader, {}, liar.id)).status).toBe(400);
    expect(storage.objects.size).toBe(1);

    for (let i = 0; i < 4; i++) expect((await file(t.leader, t.teamId, topicId)).status).toBe(201);
    expect((await file(t.leader, t.teamId, topicId)).status).toBe(409);

    // Uploads left pending until they stopped counting cannot be finished past the limit.
    const stale = (await db.upload.findFirstOrThrow({ where: { teamId: t.teamId, ready: false } })).id;
    const filler = [1, 2, 3, 4].map((n) => ({ teamId: t.teamId, topicId, key: `${t.teamId}/filler${n}`, name: "f", type: PDF, size: 4, ready: true }));
    await db.upload.createMany({ data: filler });
    const late = await db.upload.findUniqueOrThrow({ where: { id: stale } });
    await fetch(`http://localhost:${PORT}/test/${late.key}`, { method: "PUT", headers: { "content-type": PDF }, body: "%PDF" });
    expect((await call(finishUpload, t.leader, {}, stale)).status).toBe(409);
    await db.upload.deleteMany({ where: { key: { in: filler.map((f) => f.key) } } });
    storage.objects.delete(`/test/${late.key}`);

    for (const who of [t.member, t.mentor]) expect((await get(who, first.id)).status).toBe(302);
    for (const who of [t.outsider, t.other]) expect((await get(who, first.id)).status).toBe(404);
    expect((await get(t.admin, first.id)).status).toBe(302);

    expect((await call(removeFile, t.outsider, {}, first.id)).status).toBe(404);
    await db.topic.update({ where: { id: topicId }, data: { status: "changes_requested" } });
    expect((await call(removeFile, t.member, {}, first.id)).status).toBe(200);
    expect(await db.notification.count({ where: { userId: t.mentor.id, text: { endsWith: "resubmitted a topic" } } })).toBe(1);
    expect(storage.objects.size).toBe(0);

    // The signed form: leader only, one at a time, readable by the department admin.
    expect((await judge(t.mentor, topicId, "approve", 3)).status).toBe(200);
    expect((await file(t.member, t.teamId, null)).status).toBe(403);
    const forms = [];
    for (let i = 0; i < 2; i++) {
      const form = (await file(t.leader, t.teamId, null)).body;
      await put(form.url);
      expect((await call(finishUpload, t.leader, {}, form.id)).status).toBe(200);
      forms.push(form.id);
    }
    expect(await db.upload.findMany({ where: { teamId: t.teamId, topicId: null } })).toMatchObject([{ id: forms[1] }]);
    expect(storage.objects.size).toBe(1);
    expect((await get(t.admin, forms[1])).status).toBe(302);
    expect((await get(await (await createWorld()).addAdmin(), forms[1])).status).toBe(404);
  }, 300_000);

  it("only the team and its mentor can read or post", async () => {
    const t = await setup();
    const message = { teamId: t.teamId, body: "Hello" };
    expect((await call(sendChat, t.member, message)).status).toBe(201);
    expect((await call(sendChat, t.mentor, { ...message, body: "Hi" })).status).toBe(201);
    for (const who of [t.outsider, t.other]) {
      expect((await call(sendChat, who, message)).status).toBe(404);
      expect((await call(listChat, who, { teamId: t.teamId })).status).toBe(404);
    }
    expect((await call(listChat, t.admin, { teamId: t.teamId })).status).toBe(200);
    expect((await call(listChat, await (await createWorld()).addAdmin(), { teamId: t.teamId })).status).toBe(404);
    expect((await call(sendChat, null, message)).status).toBe(401);
    const { body } = await call(listChat, t.mentor, { teamId: t.teamId });
    expect(body.messages.map((m: { body: string; mine: boolean }) => [m.body, m.mine])).toEqual([["Hello", false], ["Hi", true]]);

    // A poll asks only for what is new, plus a short overlap.
    await db.message.updateMany({ where: { teamId: t.teamId, body: "Hello" }, data: { createdAt: new Date(Date.now() - 60_000) } });
    const poll = { teamId: t.teamId, since: body.messages[1].createdAt };
    const newer = await call(listChat, t.mentor, poll);
    expect(newer.body.messages.map((m: { body: string }) => m.body)).toEqual(["Hi"]);
    expect((await call(listChat, t.outsider, poll)).status).toBe(404);
  });
});
