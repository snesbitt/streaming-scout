#!/usr/bin/env node
// scripts/check-watching-rows.mjs
//
// Offline guard, part of `npm test`: a title the live store says Susan is
// watching must keep a Currently Watching row in index.html, unless the
// watch log records it as finished.
//
// Why (2026-12-02): the 2026-11-27 watch-history resync removed the Kill
// Jackie Coming Soon row because the show had been released. Kill Jackie
// was marked "watching" live since 2026-10-17 and had no .watching-row, so
// that soon-row was the only static markup it had. Nothing in `npm test`
// noticed. The weekly live status-drift check caught it four days after the
// merge, as a failed run and a tracking issue (fixed by PR #23).
// check-status-drift.mjs also only asks whether the title appears ANYWHERE
// in index.html, which is why the gap went unseen for six weeks.
//
// This check runs before merge instead, and asks the narrower question: is
// there a <div class="watching-row" data-title="..."> for it? It reads the
// live store from the committed snapshot, backups/live-records/latest.json
// (written by scripts/backup-live-records.mjs, refreshed weekly by the
// backup job's pull request), so it needs no network.
//
// A row may still leave the page on purpose. Two ways count:
//   - the snapshot no longer says "watching" (the × on a Currently Watching
//     row deletes the live status record; the next backup PR carries that),
//   - data/STREAMING_LOG.md has an entry for the same title and season
//     marked "· finished". That is the path a Claude session takes when
//     Susan pastes "I finished X. Log it as watched and take it off
//     Currently Watching."
//
// Read-only. It never edits index.html or the log: which row replaces a
// finished one is an editorial call (same reasoning as check-status-drift).
//
// Usage: node scripts/check-watching-rows.mjs
// Exits 0 when every live "watching" title has its row, 1 otherwise.

import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { normalizeTitle, indexByBase, findCovered } from "./lib/titles.mjs";

/** data-title of every Currently Watching row in index.html. */
export function watchingRowTitles(html) {
  const out = [];
  const re = /<div class="watching-row"[^>]*data-title="([^"]+)"/g;
  for (const m of String(html).matchAll(re)) out.push(m[1]);
  return out;
}

/** Titles the log records as finished: "- **Title** · ... · finished". */
export function finishedInLog(markdown) {
  const out = [];
  for (const line of String(markdown).split("\n")) {
    const m = /^\s*-\s*\*\*(.+?)\*\*(.*)$/.exec(line);
    if (m && /·\s*finished\b/i.test(m[2])) out.push(m[1].trim());
  }
  return out;
}

/**
 * Live "watching" titles with no Currently Watching row and no "finished"
 * log entry. Returns [{ title, updatedAt }].
 */
export function findMissingWatchingRows({ statuses, indexHtml, logMarkdown }) {
  if (!Array.isArray(statuses)) {
    throw new Error("snapshot has no statuses array; refusing to treat that as nothing being watched");
  }
  const rows = new Set(watchingRowTitles(indexHtml).map(normalizeTitle));
  const finished = indexByBase(finishedInLog(logMarkdown));
  return statuses
    .filter((s) => s && s.status === "watching" && s.title)
    .filter((s) => !rows.has(normalizeTitle(s.title)))
    .filter((s) => !findCovered(s.title, finished))
    .map((s) => ({ title: s.title, updatedAt: s.updatedAt || null }));
}

function main() {
  const snapshotPath = "backups/live-records/latest.json";
  let snapshot;
  try {
    snapshot = JSON.parse(readFileSync(snapshotPath, "utf8"));
  } catch (err) {
    console.error(`Watching-rows check could not read ${snapshotPath}: ${err.message}. Restore it from git; this check needs the last live snapshot.`);
    process.exit(1);
  }
  const missing = findMissingWatchingRows({
    statuses: snapshot.statuses,
    indexHtml: readFileSync("index.html", "utf8"),
    logMarkdown: readFileSync("data/STREAMING_LOG.md", "utf8"),
  });
  const watching = snapshot.statuses.filter((s) => s && s.status === "watching").length;
  if (missing.length) {
    console.error(`Watching-rows check FAILED: ${missing.length} title(s) marked "watching" in the live snapshot (${snapshot.fetchedAt || "unknown date"}) have no Currently Watching row in index.html:\n`);
    for (const m of missing) console.error(`  - "${m.title}" (watching since ${m.updatedAt || "unknown date"})`);
    console.error(
      "\nFix one of two ways. If Susan is still watching it, keep or add a" +
      ' <div class="watching-row" data-title="..."> block with the exact live title.' +
      " If she has finished it, record it in data/STREAMING_LOG.md as an entry ending" +
      ' "· finished" (same title and season), then the row may go.'
    );
    process.exit(1);
  }
  console.log(`Watching-rows check passed: all ${watching} live "watching" title(s) in the ${snapshot.fetchedAt || ""} snapshot have a Currently Watching row or a "finished" log entry.`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) main();
