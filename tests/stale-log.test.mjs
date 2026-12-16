// tests/stale-log.test.mjs
// The stale watch-history note (2026-12-07). Two things:
//   1. the pure date logic in src/logic.mjs, and
//   2. index.html's data-log-updated equals the date on
//      data/STREAMING_LOG.md's "Last updated" line. The log itself is never
//      served (netlify.toml 404s /data/*) and a log-only push skips the
//      deploy (scripts/netlify-ignore.sh), so the page can only know the
//      sync date if it is baked into index.html. This test is what makes a
//      sync update both. Run via `node tests/stale-log.test.mjs`.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { logAgeDays, staleLogMessage, serviceGapMessages, LOG_STALE_AFTER_DAYS } from "../src/logic.mjs";

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`ok - ${name}`);
}

test("the limit is 7 days", () => {
  assert.equal(LOG_STALE_AFTER_DAYS, 7);
});

test("logAgeDays counts calendar days, ignoring time of day", () => {
  assert.equal(logAgeDays("2026-11-27", new Date("2026-11-27T23:59:00")), 0);
  assert.equal(logAgeDays("2026-11-27", new Date("2026-12-07T00:01:00")), 10);
});

test("logAgeDays returns null for a missing or malformed date", () => {
  assert.equal(logAgeDays(undefined), null);
  assert.equal(logAgeDays(""), null);
  assert.equal(logAgeDays("27 Nov 2026"), null);
  assert.equal(logAgeDays("2026-13-45"), null);
});

test("no note at 7 days, a note at 8", () => {
  assert.equal(staleLogMessage("2026-11-27", new Date("2026-12-04T12:00:00")), "");
  assert.match(staleLogMessage("2026-11-27", new Date("2026-12-05T12:00:00")), /8 days ago/);
});

test("the note names the date in the page's style and has no em dash", () => {
  const text = staleLogMessage("2026-11-27", new Date("2026-12-07T10:00:00"));
  assert.equal(
    text,
    "Watch history last synced Nov 27, 2026, 10 days ago. Picks and Currently Watching may miss anything watched since.",
  );
  assert.ok(!text.includes("—"));
});

test("a future date (clock skew) shows no note", () => {
  assert.equal(staleLogMessage("2026-12-10", new Date("2026-12-07T10:00:00")), "");
});

test("index.html's data-log-updated matches STREAMING_LOG.md's Last updated date", () => {
  const log = readFileSync("data/STREAMING_LOG.md", "utf8");
  const logDate = log.match(/\*\*Last updated:\*\*\s*(\d{4}-\d{2}-\d{2})/);
  assert.ok(logDate, 'data/STREAMING_LOG.md: no "**Last updated:** YYYY-MM-DD" line found');
  const html = readFileSync("index.html", "utf8");
  const attrs = [...html.matchAll(/data-log-updated="([^"]*)"/g)];
  assert.equal(attrs.length, 1, "index.html should carry exactly one data-log-updated attribute (on #stale-log)");
  assert.equal(
    attrs[0][1],
    logDate[1],
    `index.html #stale-log says data-log-updated="${attrs[0][1]}" but data/STREAMING_LOG.md says ` +
      `Last updated ${logDate[1]}. After a sync, set data-log-updated to ${logDate[1]} in index.html ` +
      "and commit both together, or the live site keeps the old date.",
  );
});

test("a service the last sync skipped gets its own note once it is over 7 days old", () => {
  const today = new Date("2026-12-16T10:00:00");
  assert.deepEqual(serviceGapMessages("Prime Video=2026-11-27", today), [
    "Prime Video history last synced Nov 27, 2026, 19 days ago. Anything watched on Prime Video since is missing from picks and Currently Watching.",
  ]);
  assert.deepEqual(serviceGapMessages("Prime Video=2026-12-10", today), []);
  assert.deepEqual(serviceGapMessages("", today), []);
  assert.deepEqual(serviceGapMessages("Prime Video=bad; Hulu=2026-11-01", today).length, 1);
});

console.log(`\nstale-log: ${passed} passed`);
