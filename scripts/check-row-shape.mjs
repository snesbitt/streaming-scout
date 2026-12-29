// scripts/check-row-shape.mjs
//
// Offline check, part of `npm test`. Every title row in index.html must have
// its closing </div> at the same indent as its opening tag, before the next
// row starts. scripts/lib/rows.mjs relies on that to remove a row, and it
// refuses to guess when the shape is wrong.
//
// Added 2026-12-29. Four Coming Soon rows had drifted to a 16-space indent,
// and the weekly dismiss-drift job stopped on the first of them, so five live
// dismissals never reached data/EXCLUDED_TITLES.md and no sync PR opened.
// This check moves that failure to the day the row is written.
//
// Node 18+. No dependencies.

import { readFileSync } from "node:fs";
import { misshapenRows } from "./lib/rows.mjs";

const bad = misshapenRows(readFileSync("index.html", "utf8"));
if (bad.length) {
  console.error("Row shape check FAILED. These rows have no closing </div> at their own indent:");
  for (const b of bad) console.error(`  - line ${b.line}: "${b.title}" opens at ${b.indent} spaces`);
  console.error("Fix: re-indent the row so its opening <div> and closing </div> line up, like the rows around it.");
  process.exit(1);
}
console.log("Row shape check passed: every title row closes at its own indent.");
