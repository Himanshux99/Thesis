import { expect, test } from "@playwright/test";
import { createWorld } from "../tests/world";
import { fitsScreen, logIn, yes } from "./helpers";

test.use({ viewport: { width: 375, height: 800 } });

test("add a batch, promote into it, and switch between them on a phone", async ({ browser }) => {
  const w = await createWorld({ students: 1 });
  const admin = await w.addAdmin();

  const office = await logIn(browser, admin.email);
  await office.goto("/admin/cycle");
  await office.getByLabel("New batch name").fill("Fourth year");
  await office.getByRole("button", { name: "Add batch" }).click();
  await expect(office.getByTestId("batch-Fourth year")).toBeVisible();

  await office.getByLabel("Promote everyone from").selectOption({ label: "2026-27" });
  await office.getByLabel("Into").selectOption({ label: "Fourth year" });
  await office.getByRole("button", { name: "Promote" }).click();
  await yes(office);
  await expect(office.getByTestId("batch-2026-27")).toContainText("Closed");
  await fitsScreen(office);

  await office.getByRole("button", { name: "Set up Fourth year" }).click();
  await expect(office.getByRole("heading", { name: "Batch setup: Fourth year" })).toBeVisible();
  await office.getByLabel("IT division B").check();
  await office.getByRole("button", { name: "Save divisions" }).click();
  await expect(office.getByTestId("list-division").getByText("✓ No unsaved changes")).toBeVisible();
  await fitsScreen(office);

  const student = await logIn(browser, w.students[0].email);
  // Switching must not reload the page: this mark would be lost.
  await student.evaluate(() => Object.assign(window, { kept: true }));
  await student.getByRole("button", { name: "Open menu" }).click();
  // The open drawer fills the phone and the page under it does not scroll.
  const scroll = () => student.evaluate(() => getComputedStyle(document.documentElement).overflowY);
  expect(await scroll()).toBe("hidden");
  const box = await student.locator("aside").boundingBox();
  expect(box?.width).toBe(student.viewportSize()?.width);
  await student.screenshot({ path: "test-results/drawer.png" });
  await student.getByLabel("Batch", { exact: true }).selectOption({ label: "2026-27 (closed)" });
  await expect(student.getByText("You can read it but not change it.")).toBeVisible();
  await fitsScreen(student);
  await student.getByLabel("Batch", { exact: true }).selectOption({ label: "Fourth year" });
  await student.keyboard.press("Escape");
  expect(await scroll()).not.toBe("hidden");
  await expect(student.getByRole("button", { name: "Create team" })).toBeVisible();
  expect(await student.evaluate(() => "kept" in window)).toBe(true);
  await student.getByText("Your division and roll number").click();
  await expect(student.getByText("✓ No unsaved changes")).toBeVisible();
  await student.getByLabel("Roll number").fill("F1");
  await expect(student.getByText("● Unsaved changes")).toBeVisible();
  await student.getByRole("button", { name: "Save details" }).click();
  await expect(student.getByText("Your division and roll number: IT A F1")).toBeVisible();
  await student.getByLabel("Roll number").fill("F2");
  await student.getByLabel("Roll number").fill("F1");
  await expect(student.getByText("✓ No unsaved changes")).toBeVisible();
  await fitsScreen(student);
});
