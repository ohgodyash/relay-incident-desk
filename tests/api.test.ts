import assert from "node:assert/strict";
import test from "node:test";
import inject from "light-my-request";
import { createApp } from "../server/app.ts";
import type { IncidentStore } from "../server/store.ts";
import {
  openIncident,
  type Incident,
  type Report,
} from "../shared/incidents.ts";

const report: Report = {
  title: "  Checkout returns an error  ",
  service: "Billing",
  severity: "Critical",
  owner: "Maya Chen",
  description: "Payments fail after authorization.",
};

function fixture() {
  const records = new Map<string, Incident>();
  const store: IncidentStore = {
    async list() {
      return Array.from(records.values());
    },
    async find(id) {
      return records.get(id) ?? null;
    },
    async insert(row) {
      records.set(row.id, row);
    },
    async replace(row, version) {
      if (records.get(row.id)?.version !== version) return false;
      records.set(row.id, row);
      return true;
    },
    async remove(id, version) {
      return records.get(id)?.version === version && records.delete(id);
    },
  };
  const app = createApp(store);
  function call(
    method: "GET" | "PATCH" | "POST" | "DELETE",
    path = "",
    payload?: object | string,
  ) {
    return inject(app, {
      method,
      url: "/api/incidents" + path,
      ...(payload === undefined ? {} : { payload }),
      headers: payload ? { "content-type": "application/json" } : {},
    });
  }
  return { records, store, call, app };
}

test("create, read, edit, resolve, reopen and delete an incident", async () => {
  const { call, records } = fixture();
  const created = await call("POST", "", report);
  assert.equal(created.statusCode, 201);
  const incident: Incident = created.json();
  assert.equal(incident.title, report.title.trim());
  assert.equal(incident.version, 1);
  assert.equal(incident.status, "Investigating");
  assert.equal(created.headers.location, "/api/incidents/" + incident.id);
  assert.equal((await call("GET")).json().length, 1);
  const path = "/" + incident.id;
  assert.deepEqual((await call("GET", path)).json(), incident);
  const edited = await call("PATCH", path, {
    version: 1,
    owner: "Arjun Rao",
    status: "Identified",
    note: "  Cause found  ",
  });
  assert.equal(edited.statusCode, 200);
  assert.equal(edited.json().history[1].note, "Cause found");
  assert.equal(edited.json().owner, "Arjun Rao");
  const resolved = await call("PATCH", path, {
    version: 2,
    status: "Resolved",
  });
  assert.equal(resolved.json().status, "Resolved");
  const reopened = await call("PATCH", path, {
    version: 3,
    status: "Investigating",
  });
  assert.equal(reopened.json().history.length, 4);
  assert.equal((await call("DELETE", path, { version: 4 })).statusCode, 204);
  assert.equal((await call("GET", path)).statusCode, 404);
  assert.equal(records.size, 0);
});

test("invalid input never reaches storage", async () => {
  const { records, call } = fixture();
  for (const body of [
    { title: "     " },
    { owner: 7 },
    { severity: "P0" },
    { status: "Resolved" },
    { description: "a".repeat(1501) },
    { service: { $gt: "" } },
    { version: 99 },
  ]) {
    const res = await call("POST", "", { ...report, ...body });
    assert.equal(res.statusCode, 400);
    assert.ok(res.json().error);
  }
  assert.equal((await call("POST", "", "{")).statusCode, 400);
  assert.equal(
    (await call("POST", "", { ...report, description: "x".repeat(17000) }))
      .statusCode,
    413,
  );
  assert.equal((await call("GET", "/bad-id")).statusCode, 400);
  assert.equal(records.size, 0);
});

test("write routes reject text/plain and explain the required JSON type", async () => {
  const { app, records } = fixture();
  const row = openIncident(report);
  records.set(row.id, row);
  const base = "/api/incidents";
  for (const method of ["POST", "PATCH", "DELETE"] as const) {
    const res = await inject(app, {
      method,
      url: method === "POST" ? base : base + "/" + row.id,
      headers: { "content-type": "text/plain" },
      payload: JSON.stringify(
        method === "POST"
          ? report
          : method === "PATCH"
            ? { version: 1, note: "Updated" }
            : { version: 1 },
      ),
    });
    assert.equal(res.statusCode, 415);
    assert.match(res.json().error, /application\/json/);
    assert.deepEqual(Array.from(records.values()), [row]);
  }
});

test("no-op, invalid and stale updates do not corrupt history", async () => {
  const { call, records } = fixture();
  const item = openIncident(report);
  records.set(item.id, item);
  const path = "/" + item.id;
  assert.equal(
    (await call("PATCH", path, { version: 1, note: "   " })).statusCode,
    422,
  );
  assert.equal(
    (await call("PATCH", path, { version: 1, history: [] })).statusCode,
    400,
  );
  assert.equal(
    (await call("PATCH", path, { status: "Invalid", version: 1 })).statusCode,
    400,
  );
  assert.equal(
    (await call("PATCH", path, { version: 1, note: "Confirmed outage." }))
      .statusCode,
    200,
  );
  assert.equal(
    (await call("PATCH", path, { version: 1, note: "Stale reply." }))
      .statusCode,
    409,
  );
  assert.equal((await call("DELETE", path, { version: 1 })).statusCode, 409);
  assert.equal(records.get(item.id)?.history.length, 2);
});

test("a concurrent write between lookup and save returns 409", async () => {
  const { call, store, records } = fixture();
  const row = openIncident(report);
  records.set(row.id, row);
  store.replace = async () => false;
  store.remove = async () => false;
  assert.equal(
    (await call("PATCH", "/" + row.id, { version: 1, note: "Update" }))
      .statusCode,
    409,
  );
  assert.equal(
    (await call("DELETE", "/" + row.id, { version: 1 })).statusCode,
    409,
  );
});

test("storage failures provide a safe JSON error", async () => {
  const { call, store } = fixture();
  store.list = async () => {
    throw new Error("private connection string");
  };
  const response = await call("GET");
  assert.equal(response.statusCode, 503);
  assert.doesNotMatch(response.body, /private connection/);
  assert.match(response.json().error, /MongoDB/);
});
