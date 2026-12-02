// tests/watching-rows.test.mjs
//
// Unit tests for scripts/check-watching-rows.mjs, the offline guard that
// stops a rebuild or resync from dropping a Currently Watching row for a
// title the live store still says Susan is watching (2026-12-02, after
// Kill Jackie lost its only row in the 2026-11-27 resync). Offline, no I/O.

import assert from "node:assert/strict";
import { findMissingWatchingRows, watchingRowTitles, finishedInLog } from "../scripts/check-watching-rows.mjs";

let passed = 0;
function check(label, fn) {
  try {
    fn();
    passed += 1;
    console.log("ok - " + label);
  } catch (err) {
    console.error("not ok - " + label);
    throw err;
  }
}

const row = (t) => `          <div class="watching-row" data-title="${t}">\n            <div class="poster-wrap"></div>\n          </div>`;
const soon = (t) => `          <div class="soon-row" data-title="${t}"></div>`;
const watching = (title) => ({ title, status: "watching", updatedAt: "2026-10-17T19:43:35.793Z" });

check("a watching title with its row passes", () => {
  const out = findMissingWatchingRows({ statuses: [watching("Kill Jackie")], indexHtml: row("Kill Jackie"), logMarkdown: "" });
  assert.deepEqual(out, []);
});

check("the 2026-11-27 incident: only a Coming Soon row, then none, fails both times", () => {
  for (const html of [soon("Kill Jackie"), ""]) {
    const out = findMissingWatchingRows({ statuses: [watching("Kill Jackie")], indexHtml: html, logMarkdown: "" });
    assert.deepEqual(out.map((m) => m.title), ["Kill Jackie"]);
  }
});

check("an 'in progress' log entry does not excuse a dropped row", () => {
  const log = "- **Kill Jackie (Season 1)** · Prime Video (synced 2026-11-27) · in progress. Thriller";
  const out = findMissingWatchingRows({ statuses: [watching("Kill Jackie")], indexHtml: "", logMarkdown: log });
  assert.equal(out.length, 1);
});

check("a 'finished' log entry for the same title and season lets the row go", () => {
  const log = "- **Black Doves (Season 2)** · Netflix (all six episodes) · finished. London spy thriller";
  const out = findMissingWatchingRows({ statuses: [watching("Black Doves, season 2")], indexHtml: "", logMarkdown: log });
  assert.deepEqual(out, []);
});

check("finishing earlier seasons does not excuse dropping a later one", () => {
  const log = "- **Reacher (Seasons 1-3)** · Prime Video · finished";
  const out = findMissingWatchingRows({ statuses: [watching("Reacher, season 4")], indexHtml: "", logMarkdown: log });
  assert.deepEqual(out.map((m) => m.title), ["Reacher, season 4"]);
});

check("titles marked watched live are not this check's business", () => {
  const out = findMissingWatchingRows({ statuses: [{ title: "Scarpetta", status: "watched" }], indexHtml: "", logMarkdown: "" });
  assert.deepEqual(out, []);
});

check("row titles match case- and entity-insensitively", () => {
  const out = findMissingWatchingRows({ statuses: [watching("Louis Armstrong's Black & Blues")], indexHtml: row("Louis Armstrong&#39;s Black &amp; Blues"), logMarkdown: "" });
  assert.deepEqual(out, []);
});

check("a snapshot with no statuses array throws, never passes as 'nothing watched'", () => {
  assert.throws(() => findMissingWatchingRows({ statuses: undefined, indexHtml: "", logMarkdown: "" }));
});

check("helpers read only watching rows and only finished entries", () => {
  assert.deepEqual(watchingRowTitles(row("A") + soon("B") + row("C")), ["A", "C"]);
  assert.deepEqual(finishedInLog("- **A** · x · finished\n- **B** · x · in progress\nprose · finished"), ["A"]);
});

console.log(`\n${passed} passed`);
