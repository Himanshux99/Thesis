import { expect, test } from "@playwright/test";
import { db } from "../src/lib/db";
import { createWorld, PASSWORD } from "../tests/world";
import { fitsScreen, logIn, yes } from "./helpers";

test("set up a cycle, add a mentor, join by link, make teams, then two reviews with marks", async ({ browser }) => {
  const w = await createWorld({ students: 3, mentors: 1 });
  const admin = await w.addAdmin();
  const [a, b, c] = w.students;
  const [mentor] = w.mentors;

  const office = await logIn(browser, admin.email);
  await office.getByRole("link", { name: "Batches", exact: true }).click();
  await office.getByLabel("New domain").fill("Web");
  await office.getByRole("button", { name: "Add domain" }).click();
  await expect(office.getByTestId("list-domain").getByText("Web", { exact: true })).toBeVisible();
  await fitsScreen(office);
  await office.getByRole("link", { name: "Forms & timeline" }).click();
  await office.getByLabel("Domains a team must choose").fill("1");
  await office.getByRole("button", { name: "Save cycle settings" }).click();
  await fitsScreen(office);

  await office.getByRole("link", { name: "Users" }).click();
  const email = `guide.${w.department.code}@vit.edu.in`.toLowerCase();
  await office.getByLabel("Name", { exact: true }).fill("Added Mentor");
  await office.getByLabel("College email").fill(email);
  await office.getByLabel("Temporary password").fill(PASSWORD);
  await office.getByRole("button", { name: "Create mentor" }).click();
  await expect(office.getByTestId(`user-${email}`)).toBeVisible();
  await fitsScreen(office);

  const leader = await logIn(browser, a.email);
  await leader.getByRole("button", { name: "Create team" }).click();
  const code = (await leader.getByTestId("team-code").innerText()).trim();

  // The join link survives logging in.
  const member = await (await browser.newContext()).newPage();
  await member.goto(`/join/${code}`);
  await member.getByLabel("Email").fill(b.email);
  await member.getByLabel("Password").fill(PASSWORD);
  await member.getByRole("button", { name: "Log in" }).click();
  await member.getByRole("button", { name: "Join this team" }).click();
  await expect(member.getByText("You are already in a team")).toBeVisible();
  await fitsScreen(member);

  await leader.reload();
  await leader.getByLabel("Web").check();
  await leader.getByRole("button", { name: "Save domains" }).click();
  await expect(leader.getByLabel("Web")).toBeChecked();
  await leader.getByRole("button", { name: "Lock team" }).click();
  await yes(leader);
  await expect(leader.getByText(`Group ${w.department.code}1`)).toBeVisible();
  await fitsScreen(leader);

  await office.getByRole("link", { name: "Unteamed" }).click();
  await office.getByRole("link", { name: "Preview random teams" }).click();
  await expect(office.getByRole("button", { name: "Create 1 teams" })).toBeVisible();
  await fitsScreen(office);
  await office.getByRole("button", { name: "Create 1 teams" }).click();
  await yes(office);
  await expect(office.getByText("Students without a team: 0")).toBeVisible();
  expect(await db.teamMember.count({ where: { userId: c.id } })).toBe(1);

  // Allocation and topic approval have their own tests, so set them directly.
  const team = await db.team.findFirstOrThrow({ where: { cycleId: w.cycle.id, code } });
  const scope = { cycleId: w.cycle.id, departmentId: w.department.id };
  await db.allocationRequest.create({ data: { ...scope, teamId: team.id, mentorId: mentor.id, status: "accepted" } });
  await db.topic.create({ data: { teamId: team.id, title: "Chatbot", description: "A bot", status: "approved" } });
  await db.upload.create({
    data: { teamId: team.id, key: `${team.id}/signed`, name: "s.pdf", type: "application/pdf", size: 4, ready: true },
  });

  await office.getByRole("link", { name: "Forms & timeline" }).click();
  for (const review of [1, 2]) {
    const card = office.getByTestId(`form-review${review}`);
    await card.getByLabel(`Review ${review}`, { exact: true }).selectOption("yes");
    await card.getByRole("button", { name: `Save review ${review}` }).click();
    await expect(card.getByLabel(`Review ${review}`, { exact: true })).toHaveValue("yes");
  }

  const guide = await logIn(browser, mentor.email);
  for (const number of [1, 2]) {
    await leader.goto("/student/reviews");
    const form = leader.getByTestId(`review-${number}`);
    for (const user of [a, b]) {
      await form.getByLabel(`Contribution of ${user.name}`).fill("Did a part");
      await form.getByLabel(`Contribution of ${user.name}`).locator("xpath=..").getByRole("button", { name: "Save entry" }).click();
    }
    await expect(form.getByText("Every member needs an entry first.")).toBeHidden();
    await form.getByLabel("Project completion, %").fill(String(number * 40));
    await form.getByRole("button", { name: `Submit Review ${number}` }).click();
    await yes(leader);
    await expect(form.getByText("Submitted, waiting for the mentor")).toBeVisible();
    await fitsScreen(leader);

    await guide.goto(`/mentor/teams/${team.id}`);
    const marking = guide.getByTestId(`review-${number}`);
    if (number === 2) {
      await marking.getByLabel("Quality grade").fill("B");
      await marking.getByLabel("Nature of project").fill("Application");
    }
    for (const input of await marking.locator('input[name="marks[]"]').all()) await input.fill("4");
    await marking.getByRole("button", { name: "Accept and save marks" }).click();
    await yes(guide);
    await expect(marking.getByText("Completed", { exact: true })).toBeVisible();
    await fitsScreen(guide);
  }

  await member.goto("/student/reviews");
  await expect(member.getByTestId("review-2").getByText(`${a.name}: 20 / 25`)).toBeVisible();
  await member.getByRole("link", { name: /Notifications/ }).click();
  await expect(member.getByText("Review 2 is completed. Your marks are in")).toBeVisible();
  await fitsScreen(member);

  await office.getByRole("link", { name: "Marks" }).click();
  await expect(office.getByTestId(`marks-${code}`)).toBeVisible();
  await fitsScreen(office);

  await office.getByRole("link", { name: "Mentors", exact: true }).click();
  await expect(office.getByTestId(`mentor-${mentor.name}`)).toBeVisible();
  await fitsScreen(office);
  await office.goto(`/admin/teams/${team.id}`);
  await expect(office.getByText("You are acting as this team's mentor.")).toBeVisible();
  await fitsScreen(office);
  await guide.goto("/mentor");
  await fitsScreen(guide);

  // Each person changes their own password, and visitors get the landing page.
  await member.goto("/account");
  await member.getByLabel("Current password").fill(PASSWORD);
  await member.getByLabel("New password", { exact: true }).fill(`${PASSWORD}-new`);
  await member.getByLabel("Confirm new password").fill(`${PASSWORD}-new`);
  await member.getByRole("button", { name: "Change password" }).click();
  await expect(member.getByText("Password changed")).toBeVisible();
  await fitsScreen(member);
  const visitor = await (await browser.newContext()).newPage();
  await visitor.goto("/");
  await expect(visitor.getByRole("link", { name: "Log in" })).toBeVisible();
  await fitsScreen(visitor);
});
