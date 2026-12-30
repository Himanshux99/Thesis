import { describe, expect, it } from "vitest";
import { POST as firstPasswordRoute } from "@/app/api/account/first-password/route";
import { POST as importRoute } from "@/app/api/admin/users/import/route";
import { POST as createMentor } from "@/app/api/admin/users/route";
import { POST as createTeam } from "@/app/api/teams/route";
import { auth } from "@/lib/auth";
import { parseCsv, toCsv } from "@/lib/csv";
import { db } from "@/lib/db";
import { firstPassword } from "@/modules/users/import";
import { cookieFor, type User } from "./http";
import { createWorld } from "./world";

const post = async (handler: (request: Request) => Promise<Response>, cookie: string, body: object) => {
  const response = await handler(new Request("http://localhost:3000/api", { method: "POST", headers: { "content-type": "application/json", cookie }, body: JSON.stringify(body) }));
  return { status: response.status, body: await response.json() };
};
const signIn = async (email: string, password: string) => {
  const response = await auth.api.signInEmail({ body: { email, password }, asResponse: true });
  return response.ok ? response.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ") : null;
};

const STUDENTS = "first_name,last_name,email,birth_date,branch,division,roll_number";
const MENTORS = "first_name,last_name,email,birth_date";

it("reads quoted cells, commas, a byte mark and either line ending", () => {
  const rows = [["name", "note"], ['A "B"', "one, two\nthree"]];
  expect(parseCsv(toCsv(rows))).toEqual(rows);
  expect(parseCsv("a,b\n\n1,\r\n")).toEqual([["a", "b"], [""], ["1", ""]]);
});

it("builds the first password from two letters of each name and the birthday", () => {
  expect(firstPassword("Asha", "Patil", "21-11-2004")).toBe("ASPA2111");
  expect(firstPassword("Dr. Asha", "Patil", "1/2/1980")).toBe("ASPA0102");
  expect(firstPassword("Drishti", "Rao", "2004-11-21")).toBe("DRRA2111");
  expect(firstPassword("A", "Patil", "21-11-2004")).toBeNull();
  expect(firstPassword("Asha", "Patil", "31-02-2004")).toBeNull();
  expect(firstPassword("Asha", "Patil", "")).toBeNull();
});

describe("importing", () => {
  it("creates students who must set a password before anything else", async () => {
    const w = await createWorld({ students: 1 });
    const admin = await w.addAdmin();
    const office = await cookieFor(admin);
    const tag = w.department.code.toLowerCase();
    const email = `asha.${tag}@vit.edu.in`;
    const send = (lines: string[], cookie = office) => post(importRoute, cookie, { role: "student", csv: [STUDENTS, ...lines].join("\r\n") });
    const asha = `Asha,Patil,${email},21-11-2004,IT,a,r1`;

    expect((await send([asha], await cookieFor(w.students[0]))).status).toBe(403);

    // One bad row and nothing is written.
    const bad = await send([asha, "Ravi,Shah,ravi@gmail.com,21-11-2004,IT,A,R2", `Nina,Das,nina.${tag}@vit.edu.in,21-11-2004,IT,Z,R1`, asha]);
    expect(bad.status).toBe(422);
    expect(bad.body.errors.map((e: { row: number }) => e.row)).toEqual([3, 4, 4, 5]);
    expect(await db.user.count({ where: { email } })).toBe(0);

    const done = await send([asha, "", `Old,Hand,${w.students[0].email},01-01-2004,IT,A,R9`]);
    expect(done).toMatchObject({ status: 200, body: { created: 1, skipped: [w.students[0].email], errors: [] } });
    expect(await db.user.findUnique({ where: { email } })).toMatchObject({ name: "Asha Patil", role: "student", cycleId: w.cycle.id, division: "A", rollNumber: "R1", mustChangePassword: true });
    expect((await send([`Ravi,Shah,ravi.${tag}@vit.edu.in,21-11-2004,IT,A,R1`])).body.errors[0].reason).toContain("already belongs to");

    const student = (await signIn(email, "ASPA2111"))!;
    expect(student).not.toBeNull();
    const other = (await signIn(email, "ASPA2111"))!;
    expect((await post(createTeam, student, {})).status).toBe(403);
    const set = (password: string, again = password, cookie = student) => post(firstPasswordRoute, cookie, { password, again });
    expect((await set("ASPA2111")).status).toBe(400);
    expect((await set("my-own-password", "something-else")).status).toBe(400);
    expect((await set("my-own-password")).status).toBe(200);
    expect((await post(createTeam, student, {})).status).toBe(201);
    expect((await post(createTeam, other, {})).status).toBe(401); // the other login is ended
    expect((await set("another-password")).status).toBe(409);
    expect(await signIn(email, "my-own-password")).not.toBeNull();

    await db.cycle.update({ where: { id: w.cycle.id }, data: { active: false } });
    expect((await send([asha])).status).toBe(409);
  }, 300_000);

  it("adds mentors to the batch on screen, keeping accounts that exist", async () => {
    const w = await createWorld({ mentors: 1 });
    const admin = await w.addAdmin();
    const office = await cookieFor(admin);
    const second = await db.cycle.create({ data: { name: "Second", departmentId: w.department.id } });
    const email = `meera.${w.department.code.toLowerCase()}@vit.edu.in`;
    const lines = [MENTORS, `Dr. Meera,Iyer,${email},05-03-1980`, `Old,Guide,${w.mentors[0].email},05-03-1980`];
    const send = () => post(importRoute, `${office}; batch=${second.id}`, { role: "mentor", csv: lines.join("\n") });
    const before = await db.account.findFirstOrThrow({ where: { userId: w.mentors[0].id } });

    expect(await send()).toMatchObject({ status: 200, body: { created: 1, added: [w.mentors[0].email], skipped: [] } });
    const published = await db.cycleMentor.findMany({ where: { cycleId: second.id }, include: { mentor: true } });
    expect(published.map((p) => p.mentor.email).sort()).toEqual([email, w.mentors[0].email].sort());
    expect(await db.cycleMentor.count({ where: { cycleId: w.cycle.id, mentorId: w.mentors[0].id } })).toBe(1);
    expect((await db.account.findUniqueOrThrow({ where: { id: before.id } })).password).toBe(before.password);
    expect(await db.user.findUnique({ where: { id: w.mentors[0].id } })).toMatchObject({ mustChangePassword: false });
    expect(await signIn(email, "MEIY0503")).not.toBeNull();
    expect((await send()).body).toMatchObject({ created: 0, added: [], skipped: [email, w.mentors[0].email] });

    // The single form joins the batch too, until allocation starts.
    const add = (name: string) =>
      post(createMentor, `${office}; batch=${second.id}`, { name, email: `${name}.${w.department.code}@vit.edu.in`.toLowerCase(), password: "password-123" });
    expect((await add("early")).status).toBe(201);
    await db.cycle.update({ where: { id: second.id }, data: { allocationStartedAt: new Date() } });
    expect((await add("late")).status).toBe(201);
    expect(await db.cycleMentor.count({ where: { cycleId: second.id } })).toBe(3);
    expect((await send()).status).toBe(409);
  }, 300_000);
});
