import { toInput } from "../src/lib/time";
import { expect, type Browser, type Page } from "@playwright/test";
import { PASSWORD } from "../tests/world";

// Accepts the confirmation that an irreversible action opens.
export const yes = (page: Page) => page.getByTestId("confirm-yes").click();

// The tests run at phone width, where the sidebar is behind the menu button.
export async function go(page: Page, name: string | RegExp, exact = true) {
  await page.getByRole("button", { name: "Open menu" }).click();
  await page.getByRole("link", { name, exact }).click();
}

export async function logIn(browser: Browser, email: string) {
  const page = await (await browser.newContext()).newPage();
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  // The production server limits sign-ins (3 in 10 seconds), and these flows log in more people than that.
  for (;;) {
    const [response] = await Promise.all([
      page.waitForResponse((r) => r.url().includes("/sign-in")),
      page.getByRole("button", { name: "Log in" }).click(),
    ]);
    if (response.status() !== 429) break;
    await page.waitForTimeout(10_000);
  }
  await page.waitForURL(/\/(student|mentor|admin)$/);
  return page;
}

export const fitsScreen = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

// Picks a day in the date field with this label; the time keeps its default.
export async function pickDate(page: Page, label: string, date: Date) {
  await page.getByLabel(label, { exact: true }).click();
  const calendar = page.locator(`[role="dialog"][data-open]`); // the last one may still be fading out
  const day = calendar.locator(`td[data-day="${toInput(date).slice(0, 10)}"] button`);
  while (!(await day.isVisible())) await calendar.getByRole("button", { name: "Go to the Next Month" }).click();
  await day.click();
}
