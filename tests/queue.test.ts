import test from "node:test";
import assert from "node:assert/strict";
import { age, initial, selectRows } from "../client/queue.ts";
import { sampleIncidents } from "../shared/samples.ts";

const now = Date.UTC(2026, 11, 20, 10);
const reports = sampleIncidents(now);

test("search and filters compose without modifying the original list", () => {
  const result = selectRows(reports, {
    ...initial,
    search: "  MAYA ",
    filter: "Active",
    severity: "Critical",
    service: "Billing",
  });
  assert.deepEqual(
    result.map((item) => item.id),
    ["INC-73AC1208"],
  );
  assert.equal(
    selectRows(reports, { ...initial, search: "nothing to find" }).length,
    0,
  );
  assert.equal(reports.length, 12);
});

test("sorting respects report times and severity", () => {
  assert.equal(
    selectRows(reports, { ...initial, sort: "Oldest report" })[0].title,
    "Backup window exceeded",
  );
  assert.equal(
    selectRows([...reports].reverse(), {
      ...initial,
      sort: "Highest severity",
    })[0].severity,
    "Critical",
  );
  assert.equal(
    selectRows(reports, { ...initial, filter: "Resolved" }).length,
    6,
  );
});

test("relative age labels handle minute, hour and day boundaries", () => {
  for (const [minutes, expected] of [
    [0, "Just now"],
    [59, "59m ago"],
    [60, "1h ago"],
    [1440, "1d ago"],
  ] as const) {
    assert.equal(
      age(new Date(now - minutes * 60000).toISOString(), now),
      expected,
    );
  }
});
