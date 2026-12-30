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
  await office.getByRole("group", { name: "Topic form" }).getByLabel("Started").check();
  await office.getByRole("button", { name: "Save topic form" }).click();
  await expect(office.getByRole("group", { name: "Topic form" }).getByLabel("Started")).toBeChecked();
  await fitsScreen(office);

  const lead = await logIn(browser, student.email);
  await lead.getByRole("link", { name: "Topics and chat" }).click();
  await lead.getByRole("button", { name: "Add topic" }).click();
  await lead.getByLabel("Title").fill("Chatbot");
  await lead.getByLabel("Description").fill("A bot");
  await lead.getByLabel("Link 1", { exact: true }).fill("https://example.com/one");
  await lead.getByRole("button", { name: "Add another link" }).click();
  await lead.getByLabel("Link 2", { exact: true }).fill("https://example.com/two");
  await lead.getByLabel("Attachment").setInputFiles({ name: "plan.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF") });
  await fitsScreen(lead);
  await lead.getByRole("button", { name: "Save draft" }).click();
  await lead.getByRole("button", { name: "Add topic" }).click();
  await expect(lead.getByLabel("Title")).toHaveValue("");
  await lead.getByLabel("Title").fill("Parking finder");
  await lead.getByRole("button", { name: "Save draft" }).click();
  await expect(lead.getByRole("dialog")).toHaveCount(0);
  await lead.reload();
  await expect(lead.getByTestId("draft-Parking finder")).toBeVisible();
  await fitsScreen(lead);
  await lead.getByTestId("draft-Chatbot").getByRole("button", { name: "Edit draft" }).click();
  await expect(lead.getByLabel("Title")).toHaveValue("Chatbot");
  await expect(lead.getByLabel("Link 2", { exact: true })).toHaveValue("https://example.com/two");
  await lead.getByLabel("Attachment").setInputFiles({ name: "plan.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF") });
  await lead.getByRole("button", { name: "Submit topic" }).click();
  const card = lead.getByTestId("topic-Chatbot");
  await expect(card).toBeVisible();
  await expect(lead.getByTestId("draft-Chatbot")).toHaveCount(0);
  await expect(lead.getByTestId("draft-Parking finder")).toBeVisible();
  await expect(card.getByRole("link", { name: "plan.pdf" })).toBeVisible();
  await expect(card.getByText("2 links")).toBeVisible();
  await card.getByRole("button", { name: "Read more" }).click();
  const topic = lead.getByTestId("topic-full-Chatbot");
  await expect(topic.getByRole("link", { name: "plan.pdf" })).toBeVisible();
  await fitsScreen(lead);

  const guide = await logIn(browser, mentor.email);
  await guide.getByRole("link", { name: "Topics, reviews and chat" }).click();
  await guide.getByTestId("topic-Chatbot").getByRole("button", { name: "Review and take action" }).click();
  const review = guide.getByTestId("topic-full-Chatbot");
  await expect(review.getByRole("link", { name: "plan.pdf" })).toBeVisible();
  await review.getByRole("radio", { name: "Request changes" }).check();
  await review.getByLabel("Feedback").fill("Say who it is for");
  await review.getByRole("button", { name: "Send decision" }).click();
  await yes(guide);
  await expect(review.getByText("Changes requested", { exact: true })).toBeVisible();
  await review.getByRole("button", { name: "Close" }).click();
  await expect(guide.getByTestId("topic-Chatbot").getByText("Say who it is for")).toBeVisible();
  await guide.getByLabel("Message").fill("Who is it for?");
  await guide.getByRole("button", { name: "Send", exact: true }).click();
  await expect(guide.getByRole("listitem").filter({ hasText: "Who is it for?" })).toBeVisible();
  // Enter sends with a mouse and keyboard; on a phone, as here, it starts a new line.
  const desk = await browser.newContext({ storageState: await guide.context().storageState(), viewport: { width: 1366, height: 800 }, hasTouch: false, isMobile: false });
  const typed = await desk.newPage();
  await typed.goto(guide.url());
  await expect(typed.getByRole("listitem").filter({ hasText: "Who is it for?" })).toBeVisible();
  await typed.getByLabel("Message").fill("Sent with Enter");
  await typed.getByLabel("Message").press("Enter");
  await expect(typed.getByRole("listitem").filter({ hasText: "Sent with Enter" })).toBeVisible();
  await expect(typed.getByLabel("Message")).toHaveValue("");
  await typed.getByLabel('Message').scrollIntoViewIfNeeded(); await typed.screenshot({ path: "C:/Users/vk448/AppData/Local/Temp/claude/s/745733326505/scratchpad/chat-wide.png" });

  await expect(lead.getByText("Who is it for?")).toBeVisible(); // arrives without a reload
  // Coming back to the tab brings in the mentor's decision.
  const comeBack = () => lead.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await comeBack();
  await expect(topic.getByText("Say who it is for")).toBeVisible(); // in the dialog already open
  await topic.getByRole("button", { name: "Close" }).click();
  await card.getByRole("button", { name: "Respond to changes" }).click();
  await expect(topic.getByText("Say who it is for")).toBeVisible();
  await expect(topic.getByText("History")).toHaveCount(0); // only the form while editing
  const box = topic.getByLabel("Description");
  await box.fill("A bot for admissions");
  // A teammate's save must not replace what is being written.
  await db.topic.updateMany({ where: { teamId: team.id, title: "Chatbot" }, data: { description: "Theirs" } });
  await comeBack();
  await lead.waitForTimeout(2000);
  await expect(box).toHaveValue("A bot for admissions");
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
  await guide.getByTestId("topic-Chatbot").getByRole("button", { name: "Review and take action" }).click();
  await review.getByRole("radio", { name: "Approve" }).check();
  await review.getByRole("button", { name: "Send decision" }).click();
  await yes(guide);
  await expect(review.getByText("Approved: final project topic")).toBeVisible();
  await fitsScreen(guide);

  await topic.getByRole("button", { name: "Close" }).click();
  await comeBack();
  await expect(lead.getByLabel("Signed approval form")).toBeEnabled(); // not before the page has hydrated
  await lead.getByLabel("Signed approval form").setInputFiles({ name: "signed.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF") });
  await expect(lead.getByRole("link", { name: "Download signed form" })).toBeVisible();
  await lead.getByLabel("GitHub repository").fill("https://github.com/acme/chatbot");
  await lead.getByRole("button", { name: "Save GitHub link" }).click();
  await expect(lead.getByRole("link", { name: "https://github.com/acme/chatbot" })).toBeVisible();
  await guide.reload();
  await expect(guide.getByRole("link", { name: "https://github.com/acme/chatbot" })).toBeVisible();
  await expect(guide.getByRole("link", { name: "Download signed form" })).toBeVisible();
  await fitsScreen(guide);
  await card.getByRole("button", { name: "Read more" }).click();
  await topic.getByText("History").click();
  await fitsScreen(lead);

  await go(office, "Teams");
  await expect(office.getByRole("definition").filter({ hasText: /^Chatbot$/ })).toBeVisible();
  await expect(office.getByRole("link", { name: "signed.pdf" })).toBeVisible();
  await fitsScreen(office);
  storage.close();
});
