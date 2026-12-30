import { expect, test } from "@playwright/test";
import { db } from "../src/lib/db";
import { createWorld, PASSWORD } from "../tests/world";
import { fitsScreen, go, logIn } from "./helpers";

test("the admin imports a student, edits them, and reads the reports", async ({ browser }) => {
  const w = await createWorld({ students: 2, mentors: 1 });
  const admin = await w.addAdmin();
  const [leader, member] = w.students;
  const scope = { cycleId: w.cycle.id, departmentId: w.department.id };
  const team = await db.team.create({
    data: {
      ...scope,
      code: w.department.code.slice(2),
      groupId: `${w.department.code}1`,
      leaderId: leader.id,
      lockedAt: new Date(),
      members: { create: [leader, member].map((s) => ({ userId: s.id, ...scope })) },
    },
  });
  await db.allocationRequest.create({ data: { ...scope, teamId: team.id, mentorId: w.mentors[0].id, status: "accepted" } });
  const marks = { "Progress of implementation": 8, "Individual contribution": 7, "Paper publication status": 3 };
  await db.review.create({ data: { teamId: team.id, number: 1, status: "completed", completion: 40, marks: { create: { userId: leader.id, marks } } } });

  const office = await logIn(browser, admin.email);
  await go(office, "Users");
  const email = `asha.${w.department.code}@vit.edu.in`.toLowerCase();
  await office.getByLabel("CSV file of students").setInputFiles({
    name: "students.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(`first_name,last_name,email,birth_date,branch,division,roll_number\r\nAsha,Patil,${email},21-11-2004,IT,A,R1\r\n`),
  });
  await office.getByRole("button", { name: "Import students" }).click();
  await expect(office.getByTestId("import-student-result")).toContainText("Accounts created: 1");
  await expect(office.getByTestId(`user-${email}`)).toBeVisible();
  await fitsScreen(office);

  // The imported password gets them in, and no further until they choose their own.
  const asha = await (await browser.newContext()).newPage();
  await asha.goto("/login");
  await asha.getByLabel("Email").fill(email);
  await asha.getByLabel("Password").fill("ASPA2111");
  await asha.getByRole("button", { name: "Log in" }).click();
  await asha.waitForURL("**/set-password");
  await asha.goto("/student");
  await asha.waitForURL("**/set-password");
  await fitsScreen(asha);
  await asha.getByLabel("New password", { exact: true }).fill(PASSWORD);
  await asha.getByLabel("Confirm new password").fill(PASSWORD);
  await asha.getByRole("button", { name: "Set password" }).click();
  await asha.waitForURL(/\/student$/);

  await office.getByRole("link", { name: "Edit Asha Patil" }).click();
  await office.waitForURL(/\/admin\/users\/.+/); // the list has a "Name" box too
  await office.getByLabel("Name", { exact: true }).fill("Asha R Patil");
  await office.getByRole("button", { name: "Save account" }).click();
  await expect(office.getByRole("heading", { name: "Asha R Patil" })).toBeVisible();
  await fitsScreen(office);

  await go(office, "Analytics");
  await expect(office.getByRole("heading", { name: "Branches and divisions" })).toBeVisible();
  await fitsScreen(office);

  await go(office, "Marks");
  await office.getByRole("searchbox", { name: "Find marks" }).fill(leader.name);
  const table = office.getByRole("table");
  await expect(table.getByRole("button", { name: leader.name })).toHaveAttribute("aria-expanded", "true");
  await expect(table.getByRole("row", { name: leader.name })).toContainText("18");
  await expect(table.getByRole("button", { name: member.name })).toHaveCount(0);
  await fitsScreen(office);
  await office.getByRole("searchbox", { name: "Find marks" }).fill(member.name);
  await expect(table.getByRole("row", { name: member.name })).toContainText("Not marked");
  const [report] = await Promise.all([office.waitForEvent("download"), office.getByRole("link", { name: "Download marks report" }).click()]);
  expect(report.suggestedFilename()).toBe("marks-2026-27.csv");
});
