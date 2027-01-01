// How many orders a day (handover 74). Used by both halves. No other place holds one of these two numbers.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
export const MOST = 50;    // the most orders a day. Only code can change it, never Slack and never a file
export const USUAL = 30;   // the daily limit when his file is missing or holds no number from 1 to MOST
export const LIMIT_FILE = process.env.LIFEOS_BUILD_LIMIT_FILE || path.join(os.homedir(), ".config", "lifeos-next", "build-limit"), FILE_NAME = "~/.config/lifeos-next/build-limit", CODE_NAME = "build/limits.mjs";
const good = (n) => Number.isInteger(n) && n >= 1 && n <= MOST;
// what an order says, as the Builder takes it: never above MOST
export const limitOf = (x) => (Number.isInteger(x) && x >= 1 ? Math.min(x, MOST) : USUAL);
export function writeLimit(n, file = LIMIT_FILE) { if (!good(n)) return false; fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 }); const tmp = `${file}.${process.pid}.tmp`; fs.writeFileSync(tmp, n + "\n", { mode: 0o600 }); fs.renameSync(tmp, file); return true; }
// his number, read again each time, so a change counts at once. A missing file is made with USUAL. One line in the log for each new fault
export function limitReader(file = LIMIT_FILE, log = () => {}) {
  let told = null; return () => {
    let t = null; try { t = fs.readFileSync(file, "utf8"); } catch { /* not there */ }
    const n = t !== null && /^\s*\d{1,3}\s*$/.test(t) ? Number(t) : NaN; if (good(n)) { told = null; return n; }
    if (told !== String(t)) { told = String(t); log(`the file with the daily limit ${t === null ? "was missing" : "holds no number from 1 to " + MOST}: I use ${USUAL}`); } if (t === null) try { writeLimit(USUAL, file); } catch { /* the number counts without the file */ } return USUAL;
  };
}
// his words, read by code, never by the model: { set: 40 }, { ask: true } or null
export function limitWish(text) {
  const s = String(text).toLowerCase().trim(); if (s.split(/\s+/).length > 14 || /\n|\b(?:budget|spend\w*|eating|food|money|grocer\w*|pages?|graph|minutes?|hours?|sleep)\b/.test(s)) return null;
  const about = /\b(?:daily|day|orders?|builds?|my|the|your) (?:order |build )?limit\b|^limit\b|\b(?:orders|builds) (?:a|per|each|every) day\b/.test(s), left = /\bhow many (?:more )?(?:orders|builds)\b/.test(s) || /\b(?:orders|builds) (?:are |do i have )?left\b/.test(s); if (!about && !left) return null;
  const verb = /\b(?:set|change|raise|lower|increase|reduce|make|put|give|let me have|i want|up|limit to)\b/.test(s) || /^(?:my )?(?:daily )?limit\b/.test(s), n = [...s.matchAll(/(?<![\d.,-])\d+(?![\d.,]*\d)/g)].map((m) => Number(m[0])), to = /\b(?:to|at|=)\s*(\d+)(?![\d.,]*\d)/.exec(s);
  if (about && verb && (to || n.length === 1)) return { set: to ? Number(to[1]) : n[0] }; return verb || left || /\?|^(?:what|which|show|tell|where|how|is|do)\b/.test(s) ? { ask: true } : null;
}
