import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { randomUUID } from "node:crypto";

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
});
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 980 },
  });
  page.setDefaultTimeout(9000);
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));
  const root = process.env.RELAY_TEST_URL || "http://127.0.0.1:4000";
  await page.goto(root);
  await page.getByRole("button", { name: "New incident" }).click();
  const editor = page.getByRole("dialog");
  const title = "QA " + randomUUID();
  await editor.getByLabel("Title").fill(title);
  await editor.getByLabel("Severity").selectOption("High");
  await editor.getByRole("button", { name: "Create incident" }).click();
  const row = page.getByRole("button", { name: new RegExp(title) });
  await row.waitFor();
  await page.reload();
  await page.getByRole("searchbox").fill(title);
  await row.click();
  await editor.getByLabel("Status").selectOption("Resolved");
  await editor.getByLabel("Add an update").fill("Fixed and confirmed.");
  await editor.getByText("Save changes").click();
  await row.getByText("Resolved").waitFor();
  await row.click();
  await editor.getByText("Fixed and confirmed.").waitFor();
  await editor.getByRole("button", { name: "Delete", exact: true }).click();
  await editor.getByText("Keep incident").click();
  await editor.getByLabel("Title").waitFor();
  await editor.getByRole("button", { name: "Delete", exact: true }).click();
  await editor.getByText("Confirm delete").click();
  await editor.waitFor({ state: "hidden" });
  assert.equal(await row.count(), 0);
  await page.getByRole("searchbox").fill("");
  assert.deepEqual(errors, []);
  for (const [width, height] of [
    [1440, 980],
    [390, 844],
    [320, 660],
  ]) {
    await page.setViewportSize({ width, height });
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    );
    if (process.argv.includes("--screenshots")) {
      await mkdir("docs", { recursive: true });
      await page.screenshot({
        path: "docs/relay-" + width + ".png",
        fullPage: true,
      });
    }
  }
  console.log("Browser workflow and viewport checks passed.");
} finally {
  await browser.close();
}
