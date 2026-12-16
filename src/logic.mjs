// src/logic.mjs
// Pure, DOM-free logic pulled out of index.html's inline <script> so it can
// be unit tested directly — the same "export the pure logic for
// testability" pattern used by vinyl-scout's audio-preview.mjs and
// travel-intelligence's fares.mjs. Everything here takes plain inputs and
// returns plain outputs; no localStorage, no fetch, no DOM.

// Has a Coming Soon title's release date arrived, as of `today`?
// dateStr is "YYYY-MM-DD" (from a .soon-row's data-date attribute).
// A missing or malformed date is treated as "not released" (stays in
// Coming Soon) rather than throwing or silently promoting bad data.
export function isReleased(dateStr, today = new Date()) {
  if (!dateStr) return false;
  const released = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(released.getTime())) return false;
  const cutoff = new Date(today);
  cutoff.setHours(0, 0, 0, 0);
  return released <= cutoff;
}

// Turns an avail-badge's title attribute ("Included with BritBox",
// "Requires Paramount+ — not one of your tracked services") into just the
// service name, for the "New · <service>" label a promoted row gets.
export function serviceLabelFromBadgeTitle(titleAttr) {
  if (!titleAttr) return "";
  return titleAttr
    .replace(/^Included with /, "")
    .replace(/^Requires /, "")
    .split(" — ")[0];
}

// Builds a promoted row's "New" score label. A promoted title with a real
// tracked-service badge gets "New · <service>"; a title with no badge at
// all (e.g. already on a fully-tracked service, no badge needed) used to
// get a dangling "New · " with an empty service name -- caught 2026-08-08
// while fixing a related staleness bug (see applyStatuses() in index.html)
// that made this exact case visible for the first time in Top Picks.
export function newPickScoreLabel(serviceLabel) {
  return serviceLabel ? `New · ${serviceLabel}` : "New";
}

// Merges a list of newly-dismissed titles into the current dismissed list.
// Pure — takes and returns plain arrays, no localStorage. Returns both the
// merged list and whether anything actually changed, so a caller can skip
// a redundant re-render/re-save when nothing new came in.
export function mergeDismissedTitles(current, incoming) {
  const merged = current.slice();
  let changed = false;
  for (const title of incoming) {
    if (!merged.includes(title)) {
      merged.push(title);
      changed = true;
    }
  }
  return { list: merged, changed };
}

// 2026-12-07: the stale watch-history warning. index.html carries the
// date of data/STREAMING_LOG.md's "Last updated" line as data-log-updated
// (tests/stale-log.test.mjs keeps the two equal), and the page shows a
// visible note when that date is more than LOG_STALE_AFTER_DAYS old on the
// day it is viewed. The note only informs: a resync needs Susan's Mac and
// her signed-in browser. Calendar days in the viewer's local time; a
// missing or malformed date returns null and shows nothing, rather than a
// warning built on a bad date.
export const LOG_STALE_AFTER_DAYS = 7;

export function logAgeDays(dateStr, today = new Date()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr || "")) return null;
  const stamp = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(stamp.getTime())) return null;
  const day = new Date(today);
  day.setHours(0, 0, 0, 0);
  return Math.round((day - stamp) / 86400000);
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// The note's text, or "" when the history is fresh enough (or the date is
// unusable). Same date style as the rest of the page ("Nov 27, 2026").
export function staleLogMessage(dateStr, today = new Date()) {
  const age = logAgeDays(dateStr, today);
  if (age === null || age <= LOG_STALE_AFTER_DAYS) return "";
  const [y, m, d] = dateStr.split("-").map(Number);
  return `Watch history last synced ${MONTHS[m - 1]} ${d}, ${y}, ${age} days ago. ` +
    "Picks and Currently Watching may miss anything watched since.";
}

// 2026-12-16: a sync can read one service and not another (on 2026-12-15
// Netflix was read but Prime Video was not, because Amazon's sites are
// blocked for Claude in Chrome). The overall date then looks fresh while
// one service is weeks behind. index.html carries the last read of each
// lagging service in data-service-synced ("Prime Video=2026-11-27", several
// joined by ";"), and this returns one sentence per service older than
// LOG_STALE_AFTER_DAYS. Remove a service from the attribute once a sync
// reads it again.
export function serviceGapMessages(spec, today = new Date()) {
  return String(spec || "")
    .split(";")
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const [name, dateStr] = part.split("=").map((s) => (s || "").trim());
      const age = logAgeDays(dateStr, today);
      if (!name || age === null || age <= LOG_STALE_AFTER_DAYS) return "";
      const [y, m, d] = dateStr.split("-").map(Number);
      return `${name} history last synced ${MONTHS[m - 1]} ${d}, ${y}, ${age} days ago. ` +
        `Anything watched on ${name} since is missing from picks and Currently Watching.`;
    })
    .filter(Boolean);
}
