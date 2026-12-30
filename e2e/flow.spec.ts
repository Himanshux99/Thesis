import { expect, test } from "@playwright/test";
import { createWorld, PASSWORD } from "../tests/world";
import { fitsScreen, go, logIn, pickDate, yes } from "./helpers";

test("invite before sign-up, rank, start, reject, accept, and a manual match", async ({ browser }) => {
  const w = await createWorld({ students: 3, mentors: 3 });
  const admin = await w.addAdmin();
  const [a, b, c] = w.students;
  const [m1, m2, m3] = w.mentors;
  const email = `new.${w.department.code}@vit.edu.in`.toLowerCase();

  const leader = await logIn(browser, a.email);
  await leader.getByRole("button", { name: "Create team" }).click();
  const code = (await leader.getByTestId("team-code").innerText()).trim();
  await leader.getByLabel("Invite by name, email or roll number").fill(b.email);
  await leader.getByRole("button", { name: `Invite ${b.name}` }).click();
  await expect(leader.getByText(b.email, { exact: true })).toBeVisible();
  await expect(leader.getByRole("button", { name: "Invite sent" })).toBeDisabled();
  await leader.getByLabel("Invite by name, email or roll number").fill(email);
  await leader.getByRole("button", { name: "Invite this email" }).click();
  await expect(leader.getByText(email, { exact: true })).toBeVisible();
  await fitsScreen(leader);

  const member = await logIn(browser, b.email);
  await member.getByRole("button", { name: "Accept invite" }).click();
  await expect(member.getByTestId("team-code")).toHaveText(code);

  const newcomer = await (await browser.newContext()).newPage();
  await newcomer.goto("/signup");
  await newcomer.getByLabel("Full name").fill("Newcomer");
  await newcomer.getByLabel("College email").fill(email);
  await newcomer.getByLabel("Password").fill(PASSWORD);
  await newcomer.getByLabel("Department").selectOption({ label: w.department.code });
  await newcomer.getByLabel("Branch").selectOption("IT");
  await newcomer.getByLabel("Division").selectOption("A");
  await newcomer.getByLabel("Roll number").fill("N1");
  await fitsScreen(newcomer);
  // Signing up signs in, which the limit on sign-ins refuses this soon after others (see `logIn`).
  await newcomer.waitForTimeout(10_000);
  await newcomer.getByRole("button", { name: "Create account" }).click();
  await newcomer.getByRole("button", { name: "Accept invite" }).click();
  await expect(newcomer.getByTestId("team-code")).toHaveText(code);

  const office = await logIn(browser, admin.email);
  await go(office, "Forms & timeline");
  await office.getByLabel("Mentors each team ranks").fill("2");
  for (const [i, days] of [1, 2].entries()) {
    await pickDate(office, `Round ${i + 1} ends`, new Date(Date.now() + days * 86_400_000));
  }
  // A search never drops a tick, and select all covers only what it shows.
  const all = office.getByLabel(/^Select all/);
  await all.check();
  await expect(office.getByText("3 of 3 selected")).toBeVisible();
  await office.getByLabel("Search mentors").fill(m1.name);
  await all.uncheck();
  await expect(office.getByText("2 of 3 selected")).toBeVisible();
  await all.check();
  await office.getByLabel("Search mentors").fill("");
  await expect(office.getByText("3 of 3 selected")).toBeVisible();
  await office.getByRole("button", { name: "Save settings" }).click();
  await expect(office.getByLabel("Round 1 ends", { exact: true })).not.toContainText("Pick a date");

  await leader.reload();
  await leader.getByRole("button", { name: "Lock team" }).click();
  await yes(leader);
  await leader.getByRole("button", { name: m1.name }).click();
  await leader.getByRole("button", { name: m2.name }).click();
  const [saved] = await Promise.all([
    leader.waitForResponse((r) => r.url().endsWith("/api/teams/preferences")),
    leader.getByRole("button", { name: "Save ranking" }).click(),
  ]);
  expect(saved.status()).toBe(200);
  await leader.reload();
  await expect(leader.getByRole("button", { name: m2.name })).toHaveAttribute("aria-pressed", "true");
  await fitsScreen(leader);

  // A second team that never ranks ends up with the admin.
  const solo = await logIn(browser, c.email);
  await solo.getByRole("button", { name: "Create team" }).click();
  const soloCode = (await solo.getByTestId("team-code").innerText()).trim();

  await go(office, "Teams");
  await office.getByTestId(`team-${soloCode}`).getByRole("button", { name: "Approve team" }).click();
  await yes(office);
  await go(office, "Forms & timeline");
  await office.getByRole("button", { name: "Start allocation" }).click();
  await yes(office);
  await expect(office.getByText("Allocation started")).toBeVisible();
  await fitsScreen(office);

  const first = await logIn(browser, m1.email);
  await first.getByRole("button", { name: "Reject" }).click();
  await yes(first);
  await expect(first.getByText("No team is waiting for you.")).toBeVisible();

  const second = await logIn(browser, m2.email);
  await second.getByRole("button", { name: "Accept" }).click();
  await yes(second);
  await expect(second.getByText("Accepted", { exact: true })).toBeVisible();
  await fitsScreen(second);

  await go(office, "Teams");
  const card = office.getByTestId(`team-${soloCode}`);
  await card.getByLabel("Mentor").selectOption({ label: `${m3.name} (0/3 taken, 0 ranked first)` });
  await card.getByRole("button", { name: "Match manually" }).click();
  await yes(office);
  await expect(card.getByText(`Mentor: ${m3.name} (manual)`)).toBeVisible();
  await expect(office.getByText("2 of 2 have a mentor")).toBeVisible();
  await fitsScreen(office);

  // Results narrow as you type, with no button and without leaving the box.
  const find = office.getByLabel("Find a team");
  await find.pressSequentially(soloCode);
  await expect(office.getByTestId(`team-${code}`)).toHaveCount(0);
  await expect(card).toBeVisible();
  await expect(find).toBeFocused();
  await expect(find).toHaveValue(soloCode);
  await find.fill("");
  await expect(office.getByTestId(`team-${code}`)).toBeVisible();

  await go(office, "Mentors");
  await office.getByLabel("Find a mentor or team").pressSequentially(m3.name);
  await expect(office.getByTestId(`mentor-${m2.name}`)).toHaveCount(0);
  await expect(office.getByTestId(`mentor-${m3.name}`)).toBeVisible();
  await fitsScreen(office);

  // Students see nothing until the admin ends allocation.
  await leader.reload();
  await expect(leader.getByText("Mentors are answering.")).toBeVisible();
  await go(office, "Forms & timeline");
  await office.getByRole("button", { name: "End allocation" }).click();
  await yes(office);
  await expect(office.getByText("Allocation ended")).toBeVisible();
  await fitsScreen(office);

  for (const page of [leader, member]) {
    await page.reload();
    await expect(page.getByText(`Mentor: ${m2.name}`)).toBeVisible();
    await fitsScreen(page);
  }
});
