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
      assert.equal((await store.list())[0].history.length, 2);
      assert.equal(await second.remove(row.id, 1), false);
      assert.equal(await store.remove(row.id, 2), true);
      assert.deepEqual(await second.list(), []);
    } finally {
      await db.dropDatabase();
    }
  } finally {
    await client.close();
  }
});
