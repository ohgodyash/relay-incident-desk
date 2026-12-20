import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { randomUUID } from "node:crypto";

import { JSDOM } from "jsdom";
import { readFileSync, readdirSync } from "node:fs";
import { sampleIncidents } from "../shared/samples.ts";
import { createApp } from "../server/app.ts";
import inject from "light-my-request";
// Exercise the actual bundle and Express routes without a listening port.
async function testDOM() {
  const repo = new Map(sampleIncidents().map((x) => [x.id, x]));
  const app = createApp({
    async list() {
      return Array.from(repo.values());
    },
    async find(id) {
      return repo.get(id) || null;
    },
    async insert(row) {
      repo.set(row.id, row);
    },
    async replace(row, v) {
      if (repo.get(row.id)?.version !== v) return false;
      repo.set(row.id, row);
      return true;
    },
    async remove(id, v) {
      if (repo.get(id)?.version !== v) return false;
      return repo.delete(id);
    },
  });
  const { window: w } = new JSDOM(readFileSync("dist/index.html", "utf8"), {
    url: "http://localhost:4000",
    runScripts: "outside-only",
    pretendToBeVisual: true,
  });
  w.HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute("open", "");
  };
  w.HTMLDialogElement.prototype.close = function () {
    this.removeAttribute("open");
  };
  w.AbortSignal = AbortSignal;
  w.structuredClone = structuredClone;
  w.fetch = async (url, options = {}) => {
    const res = await inject(app, {
      url,
      method: options.method,
      headers: options.headers,
      ...(options.body ? { payload: options.body } : {}),
    });
    return new Response(res.statusCode === 204 ? null : res.body, {
      status: res.statusCode,
      headers: res.headers,
    });
  };
  const src = readFileSync(
    "dist/assets/" + readdirSync("dist/assets").find((p) => p.endsWith(".js")),
    "utf8",
  );
  w.eval(src);
  const q = (s) => w.document.querySelector(s),
    all = (s) => Array.from(w.document.querySelectorAll(s));
  const pause = () => new Promise((r) => setTimeout(r, 100));
  const click = async (s) => {
    const el = q(s);
    assert(el, s);
    el.click();
    await pause();
  };
  const value = async (s, v) => {
    let e = q(s);
    assert(e, s);
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e), "value").set.call(
      e,
      v,
    );
    e.dispatchEvent(new w.Event("input", { bubbles: true }));
    e.dispatchEvent(new w.Event("change", { bubbles: true }));
    await pause();
  };
  await pause();
  assert.equal(all(".row").length, 8);
  await click('[aria-label="Next page"]');
  assert.equal(all(".row").length, 4);
  const editedTitle = q(".row .details strong").textContent;
  await click(".row");
  await value("[name=note]", "Investigating the latest log entries.");
  await click("button[type=submit]");
  assert.equal(q(".row .details strong").textContent, editedTitle);
  assert.ok(q('[aria-label="Previous page"]').disabled);
  await click('[aria-label="Next page"]');
  await value("input[type=search]", "checkout");
  assert.equal(all(".row").length, 1);
  await click(".matches button");
  await click(".title-row .primary");
  await value("[name=title]", "Server crash at checkout");
  await click("button[type=submit]");
  assert.equal(repo.size, 13);
  await value("input[type=search]", "Server crash");
  assert.equal(all(".row").length, 1);
  await click(".row");
  await value("[name=status]", "Resolved");
  await value("[name=note]", "Fixed issue");
  await click("button[type=submit]");
  assert.equal(q(".row .state").textContent, "Resolved");
  await click(".row");
  assert(q(".timeline").textContent.includes("Fixed issue"));
  await click(".delete");
  await click(".actions button");
  assert(q(".delete"));
  await click(".delete");
  await click(".danger");
  assert.equal(repo.size, 12);
  await click(".empty button");
  await click(".summary button:last-child");
  assert.equal(all(".row").length, 6);
  await click(".row");
  await value("[name=status]", "Investigating");
  await click("button[type=submit]");
  assert.equal(all(".row").length, 5);
  assert.equal(
    q(".summary button:last-child").getAttribute("aria-pressed"),
    "true",
  );
  assert.match(q(".toast").textContent, /no longer matches/);
  console.log(
    "PASS React build + Express + memory store: pagination, search, create, update, resolve, timeline, cancel, delete, status filters.",
  );
  w.close();
}

if (process.argv.includes("--dom")) {
  await testDOM();
} else {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
  });
  try {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 980 },
    });
    context.setDefaultTimeout(9000);
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (err) => errors.push(err.message));
    const root = process.env.RELAY_TEST_URL || "http://127.0.0.1:4000";
    await page.goto(root);
    await page.getByRole("button", { name: "New incident" }).click();
    const editor = page.getByRole("dialog");
    const title = ("QA" + randomUUID().replaceAll("-", "")).padEnd(100, "X");
    await editor.getByLabel("Title").fill(title);
    await editor.getByLabel("Severity").selectOption("High");
    await editor.getByRole("button", { name: "Create incident" }).click();
    const row = page.getByRole("button", { name: new RegExp(title) });
    await row.waitFor();
    await page.setViewportSize({ width: 320, height: 660 });
    assert.ok(
      await row
        .locator(".details strong")
        .evaluate(
          (el) =>
            el.scrollWidth <= el.clientWidth &&
            document.documentElement.scrollWidth <= window.innerWidth,
        ),
    );
    await page.setViewportSize({ width: 1440, height: 980 });
    await page.reload();
    await page.getByRole("searchbox").fill(title);
    await row.click();
    const other = await context.newPage();
    other.on("pageerror", (err) => errors.push(err.message));
    await other.goto(root);
    await other.getByRole("searchbox").fill(title);
    await other.getByRole("button", { name: new RegExp(title) }).click();
    const staleEditor = other.getByRole("dialog");
    const draft = staleEditor.getByLabel("Add an update");
    await draft.fill("Stale tab note");
    await editor.getByLabel("Status").selectOption("Resolved");
    await editor.getByLabel("Add an update").fill("Fixed and confirmed.");
    await editor.getByText("Save changes").click();
    await row.getByText("Resolved").waitFor();
    const conflict = other.waitForResponse(
      (res) => res.request().method() === "PATCH",
    );
    await staleEditor.getByText("Save changes").click();
    assert.equal((await conflict).status(), 409);
    await staleEditor
      .getByRole("alert")
      .filter({ hasText: /changed/ })
      .waitFor();
    assert.equal(await draft.inputValue(), "Stale tab note");
    await other.close();
    await page.reload();
    await page.getByRole("searchbox").fill(title);
    await row.getByText("Resolved").waitFor();
    await row.click();
    await editor.getByText("Fixed and confirmed.").waitFor();
    assert.equal(await editor.getByText("Stale tab note").count(), 0);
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
}
