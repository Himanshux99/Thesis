import { expect, it } from "vitest";
import { GET as exportMarks } from "@/app/api/admin/marks/export/route";
import { parseCsv } from "@/lib/csv";
import { db } from "@/lib/db";
import { analytics } from "@/modules/analytics";
import { getViewer } from "@/modules/auth/guard";
import { cookieFor, newTeam, type User } from "./http";
import { createWorld } from "./world";

it("reports each student's marks and sums them up for the batch", async () => {
  const w = await createWorld({ students: 3, mentors: 2 });
  const other = await createWorld({ students: 1 });
  const admin = await w.addAdmin();
  const [leader, member] = w.students; // the third has no team
  const [mentor] = w.mentors;
  await db.user.update({ where: { id: leader.id }, data: { name: "=Robot", rollNumber: "R1" } });
  await db.user.update({ where: { id: member.id }, data: { rollNumber: "R2" } });
  await newTeam(other.students[0]);
  const team = await newTeam(leader, member);
  await db.team.update({ where: { id: team.id }, data: { lockedAt: new Date() } });
  await db.allocationRequest.create({ data: { teamId: team.id, mentorId: mentor.id, status: "accepted", cycleId: w.cycle.id, departmentId: w.department.id } });
  await db.review.create({
    data: {
      teamId: team.id,
      number: 1,
      status: "completed",
      completion: 40,
      marks: { create: { userId: leader.id, marks: { "Progress of implementation": 8, "Individual contribution": 7, "Paper publication status": 0 } } },
    },
  });

  const download = async (who: User) => exportMarks(new Request("http://localhost:3000/api", { headers: { cookie: await cookieFor(who) } }));
  expect((await download(leader)).status).toBe(403);
  const text = await (await download(admin)).text();
  expect(text).toContain(`"'=Robot"`); // no spreadsheet formulas
  expect(text).not.toContain(other.students[0].name);
  const [header, ...rows] = parseCsv(text);
  const column = (name: string) => rows.map((row) => row[header.indexOf(name)]);
  expect(column("Roll number")).toEqual(["R1", "R2"]);
  expect(column("Review 1: Paper publication status (5)")).toEqual(["0", ""]); // zero marks is not the same as unmarked
  expect(column("Review 1 total (25)")).toEqual(["15", ""]);
  expect(column("Review 1 completion %")).toEqual(["40", "40"]);
  expect(column("Review 2 total (25)")).toEqual(["", ""]);

  const numbers = await analytics(await getViewer(new Headers({ cookie: await cookieFor(admin) })));
  expect(numbers.totals).toMatchObject({ students: 3, teamed: 2, mentored: 2, teams: 1, teamsMentored: 1, average: 60 });
  expect(numbers.stages.map((s) => s.value)).toEqual([1, 1, 0, 1, 0, 0]);
  expect(numbers.reviews[0]).toMatchObject({ marked: 1, average: 60, highest: 60, lowest: 60 });
  expect(numbers.reviews[0].bands.map((b) => b.count)).toEqual([0, 0, 0, 1, 0]);
  expect(numbers.reviews[0].categories.map((c) => c.average)).toEqual([80, 70, 0]);
  expect(numbers.reviews[1]).toMatchObject({ marked: 0, average: null });
  expect(numbers.classes).toEqual([{ name: "IT A", students: 3, teamed: 2, mentored: 2, average: 60 }]);
  expect(numbers.mentors.map((m) => m.taken)).toEqual([1, 0]);
}, 300_000);
