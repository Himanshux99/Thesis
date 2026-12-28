import { expect, test } from "@playwright/test";
import { db } from "../src/lib/db";
import { startFakeStorage } from "../tests/fake-storage";
import { createWorld } from "../tests/world";
import { fitsScreen, go, logIn, yes } from "./helpers";

test("start the form, submit, ask for changes, chat, approve, upload the signed form, link GitHub", async ({ browser }) => {
  const storage = await startFakeStorage(3199);
  const w = await createWorld({ students: 1, mentors: 1 });
  const admin = await w.addAdmin();
  const [student] = w.students;
  const [mentor] = w.mentors;
  const scope = { cycleId: w.cycle.id, departmentId: w.department.id };
  const team = await db.team.create({
    data: {
      ...scope,
      code: w.department.code.slice(2),
      leaderId: student.id,
      lockedAt: new Date(),
      members: { create: { userId: student.id, ...scope } },
    },
  });
  await db.allocationRequest.create({ data: { ...scope, teamId: team.id, mentorId: mentor.id, status: "accepted" } });

  const office = await logIn(browser, admin.email);
  await go(office, "Forms & timeline");
  await office.getByLabel("Topic form").selectOption("yes");
  await office.getByRole("button", { name: "Save topic form" }).click();
  await expect(office.getByLabel("Topic form")).toHaveValue("yes");
  await fitsScreen(office);

  const lead = await logIn(browser, student.email);
  await lead.getByRole("link", { name: "Topics and chat" }).click();
  await lead.getByRole("button", { name: "Add topic" }).click();
  await lead.getByLabel("Title").fill("Chatbot");
  await lead.getByLabel("Description").fill("A bot");
  await lead.getByLabel("Attachment").setInputFiles({ name: "plan.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF") });
  await fitsScreen(lead);
  await lead.getByRole("button", { name: "Submit topic" }).click();
  const card = lead.getByTestId("topic-Chatbot");
  await expect(card.getByText("1 file")).toBeVisible();
  await card.getByRole("button", { name: "Read more" }).click();
  const topic = lead.getByTestId("topic-full-Chatbot");
  await expect(topic.getByRole("link", { name: "plan.pdf" })).toBeVisible();
  await fitsScreen(lead);

  const guide = await logIn(browser, mentor.email);
  await guide.getByRole("link", { name: "Topics, reviews and chat" }).click();
  await guide.getByTestId("topic-Chatbot").getByRole("button", { name: "Read more" }).click();
  const review = guide.getByTestId("topic-full-Chatbot");
  await expect(review.getByRole("link", { name: "plan.pdf" })).toBeVisible();
  await review.getByLabel("Decision").selectOption("changes");
  await review.getByLabel("Feedback").fill("Say who it is for");
  await review.getByRole("button", { name: "Send decision" }).click();
  await yes(guide);
  await expect(review.getByText("Changes requested", { exact: true })).toBeVisible();
  await review.getByRole("button", { name: "Close" }).click();
  await guide.getByLabel("Message").fill("Who is it for?");
  await guide.getByRole("button", { name: "Send", exact: true }).click();

  await expect(lead.getByText("Who is it for?")).toBeVisible(); // arrives without a reload
  await lead.reload();
  await card.getByRole("button", { name: "Read more" }).click();
  await expect(topic.getByText("Say who it is for")).toBeVisible();
  const box = topic.getByLabel("Description");
  await box.fill("A bot for admissions");
  await box.evaluate((el: HTMLTextAreaElement) => el.setSelectionRange(10, 20));
  await topic.getByRole("button", { name: "Bold", exact: true }).click();
  await expect(box).toHaveValue("A bot for **admissions**");
  await box.evaluate((el: HTMLTextAreaElement) => el.setSelectionRange(2, 5));
  await topic.getByRole("button", { name: "Italic", exact: true }).click();
  await expect(box).toHaveValue("A *bot* for **admissions**");
  await topic.getByRole("button", { name: "Preview" }).click();
  await expect(topic.locator("em", { hasText: "bot" })).toBeVisible();
  await topic.getByRole("button", { name: "Write" }).click();
  await topic.getByRole("button", { name: "Save changes" }).click();
  await expect(topic.getByText("Waiting for the mentor")).toBeVisible();

  await expect(topic.locator("strong", { hasText: "admissions" })).toBeVisible();

  await guide.reload();
  await guide.getByTestId("topic-Chatbot").getByRole("button", { name: "Read more" }).click();
  await review.getByLabel("Decision").selectOption("approve");
  await review.getByRole("button", { name: "Send decision" }).click();
  await yes(guide);
  await expect(review.getByText("Approved: final project topic")).toBeVisible();
  await fitsScreen(guide);

  await lead.reload();
  await expect(lead.getByLabel("Signed approval form")).toBeEnabled(); // not before the page has hydrated
  await lead.getByLabel("Signed approval form").setInputFiles({ name: "signed.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF") });
  await expect(lead.getByRole("link", { name: "signed.pdf" })).toBeVisible();
  await lead.getByLabel("GitHub repository").fill("https://github.com/acme/chatbot");
  await lead.getByRole("button", { name: "Save GitHub link" }).click();
  await expect(lead.getByRole("link", { name: "https://github.com/acme/chatbot" })).toBeVisible();
  await card.getByRole("button", { name: "Read more" }).click();
  await topic.getByText("History").click();
  await fitsScreen(lead);

  await go(office, "Teams");
  await expect(office.getByText("Topic: Chatbot")).toBeVisible();
  await expect(office.getByRole("link", { name: "Signed form: signed.pdf" })).toBeVisible();
  await fitsScreen(office);
  storage.close();
});
