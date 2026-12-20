import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import inject from "light-my-request";
import { MongoClient } from "mongodb";
import { createApp } from "../server/app.ts";
import { mongoStore } from "../server/store.ts";
import { sampleIncidents } from "../shared/samples.ts";

test("MongoDB persists reports, enforces unique IDs and rejects conflicting writes", async () => {
  const client = new MongoClient(
    process.env.TEST_MONGODB_URI || "mongodb://127.0.0.1:27017",
    {
      serverSelectionTimeoutMS: 4000,
      timeoutMS: 10000,
    },
  );
  const name = "relay_test_" + randomUUID().replaceAll("-", "");
  try {
    await client.connect();
    const db = client.db(name);
    try {
      const store = await mongoStore(db);
      const row = sampleIncidents()[0];
      await store.insert(row);
      await assert.rejects(store.insert(row), { code: 11000 });
      const second = await mongoStore(db);
      assert.deepEqual(await second.find(row.id), row);
      const app = createApp(second);
      const url = "/api/incidents/" + row.id;
      const updates = await Promise.all(
        ["First note", "Second note"].map((note) =>
          inject(app, { url, method: "PATCH", payload: { version: 1, note } }),
        ),
      );
      assert.deepEqual(updates.map((r) => r.statusCode).sort(), [200, 409]);
      const winner = updates.findIndex((r) => r.statusCode === 200);
      const saved = await store.find(row.id);
      assert.deepEqual(saved, updates[winner].json());
      assert.equal(saved?.version, 2);
      assert.equal(saved?.history.length, 2);
      assert.equal(
        saved?.history[1].note,
        winner === 0 ? "First note" : "Second note",
      );
      const stale = await inject(app, {
        url,
        method: "DELETE",
        payload: { version: 1 },
      });
      assert.equal(stale.statusCode, 409);
      const invalid = await inject(app, {
        url,
        method: "PATCH",
        payload: { version: 2, history: [] },
      });
      assert.equal(invalid.statusCode, 400);
      assert.equal(await second.remove(row.id, 1), false);
      assert.deepEqual(await second.find(row.id), saved);
      assert.equal(await store.remove(row.id, 2), true);
      assert.deepEqual(await second.list(), []);
    } finally {
      await db.dropDatabase();
    }
  } finally {
    await client.close();
  }
});
