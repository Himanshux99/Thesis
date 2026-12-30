import { expect, test } from "@playwright/test";
import { db } from "../src/lib/db";
import { createWorld, PASSWORD } from "../tests/world";
import { fitsScreen, go, logIn, yes } from "./helpers";

test("set up a cycle, add a mentor, join by link, make teams, then two reviews with marks", async ({ browser }) => {
  const w = await createWorld({ students: 3, mentors: 1 });
  const admin = await w.addAdmin();
  const [a, b, c] = w.students;
  const [mentor] = w.mentors;

  const office = await logIn(browser, admin.email);
  await go(office, "Batch setup");
  await office.getByLabel("New domain").fill("Web");
  await office.getByRole("button", { name: "Add domain" }).click();
  await expect(office.getByTestId("list-domain").getByText("Web", { exact: true })).toBeVisible();
  await fitsScreen(office);
  // The sidebar is the same element on the next page, not a new one.
  await office.locator("nav").evaluate((nav) => nav.setAttribute("data-kept", ""));
  await go(office, "Forms & timeline");
  await office.getByLabel("Domains a team must choose").fill("1");
  await expect(office.locator("nav")).toHaveAttribute("data-kept", "");
  await office.getByRole("button", { name: "Save cycle settings" }).click();
  await fitsScreen(office);

  await go(office, "Users");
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

  await go(office, "Unteamed");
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

  await go(office, "Forms & timeline");
  for (const review of [1, 2]) {
    const card = office.getByTestId(`form-review${review}`);
    await card.getByRole("group", { name: `Review ${review}`, exact: true }).getByLabel("Started").check();
    await card.getByRole("button", { name: `Save review ${review}` }).click();
    await expect(card.getByRole("group", { name: `Review ${review}`, exact: true }).getByLabel("Started")).toBeChecked();
  }

  const guide = await logIn(browser, mentor.email);
  for (const number of [1, 2]) {
    // Home names the current step and leads to it.
    await leader.goto("/student");
    await expect(leader.getByRole("heading", { name: `Add your contribution to Review ${number}` })).toBeVisible();
    await fitsScreen(leader);
    await leader.getByRole("link", { name: `Go to Review ${number}` }).click();
    await expect(leader).toHaveURL(new RegExp(`/student/reviews#review-${number}$`));
    const form = leader.getByTestId(`review-${number}`);
    await expect(form.getByRole("button", { name: `Submit Review ${number}` })).toBeDisabled();
    for (const user of [a, b]) {
      if (user === b) {
        await form.getByRole("button", { name: "Add contribution of another member" }).click();
        await form.getByLabel("Whose contribution?").selectOption({ label: b.name });
      }
      await form.getByLabel(`Contribution of ${user.name}`).fill("Did a part");
      await form.getByLabel(`Contribution of ${user.name}`).locator("xpath=..").getByRole("button", { name: "Save entry" }).click();
    }
    await expect(form.getByText("Every member needs an entry first.")).toBeHidden();
    // The leader can attach a file to any saved entry, a teammate's included.
    await expect(form.getByLabel("Attach a file")).toHaveCount(2);
    // A teammate reads what is already written, without being able to edit it.
    await member.goto("/student/reviews");
    await expect(member.getByTestId(`review-${number}`).getByRole("paragraph").filter({ hasText: "Did a part" })).toHaveCount(2);
    // A saved entry is text with a pencil, and only for your own unless you lead.
    await expect(member.getByTestId(`review-${number}`).getByRole("button", { name: /^Edit .*contribution$/ })).toHaveCount(1);
    await expect(form.getByRole("button", { name: "Save entry" })).toHaveCount(0);
    await form.getByLabel("Project completion").fill(String(number * 40));
    await form.getByRole("button", { name: `Submit Review ${number}` }).click();
    await yes(leader);
    await expect(form.getByText("Submitted, waiting for the mentor")).toBeVisible();
    await expect(form.getByRole("button", { name: "Save changes" })).toBeHidden();
    await form.getByText("Edit review").click();
    await expect(form.getByRole("button", { name: "Save changes" })).toBeVisible();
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
  await member.getByRole("tab", { name: /Review 2/ }).click();
  await expect(member.getByTestId("review-2").getByRole("row", { name: a.name })).toContainText("20 / 25");
  await go(member, /Notifications/);
  await expect(member.getByText("Review 2 is completed. Your marks are in")).toBeVisible();
  await fitsScreen(member);

  await go(office, "Marks");
  await expect(office.getByTestId(`marks-${code}`)).toBeVisible();
  await fitsScreen(office);

  await go(office, "Mentors");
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
  await expect(visitor.getByRole("link", { name: "Log in" }).first()).toBeVisible();
  await fitsScreen(visitor);
});
