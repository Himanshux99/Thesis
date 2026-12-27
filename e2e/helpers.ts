import { expect, type Browser, type Page } from "@playwright/test";
import { PASSWORD } from "../tests/world";

// Accepts the confirmation that an irreversible action opens.
export const yes = (page: Page) => page.getByTestId("confirm-yes").click();

export async function logIn(browser: Browser, email: string) {
  const page = await (await browser.newContext()).newPage();
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Log in" }).click();
  await page.waitForURL(/\/(student|mentor|admin)$/);
  return page;
}

export const fitsScreen = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
