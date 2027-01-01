// His wishes (handover 74): "taste" is a standing wish for all his pages, it travels with every later order; "system" is a wish for the system itself, which the CIO cannot change:
// it stands on the wish list in his own words, and Claude Code builds from it only after his yes.   node wishes.mjs   prints the wish list (only when he asks for it)
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { DatabaseSync } from "node:sqlite";

// words that make a wish a standing one. Without one of them a wish is never kept for all pages without a question
export const STANDING = /\b(?:always|never|from now on|by default|in general|every time|everywhere|(?:on|in|for) (?:my|the) (?:pages|dashboards)|(?:every|each) (?:new |future )?(?:page|dashboard)|(?:all|any) (?:of )?(?:my |the |new |future |other )*(?:pages|dashboards)|(?:new|future) pages)\b/i, HERE = /\b(?:this|the|that) (?:(?!(?:on|in|for|at|every|each|all)\b)\w+ ){0,3}?(?:page|dashboard)\b(?! rules?\b)/i;
// a taste that asks for other colors or letters needs the freedom for it; "never use orange" does not
export const wantsLook = (t, look) => look.test(t) && !/\b(?:never|no|not|don'?t|without|avoid)\b/i.test(t);
const words = (t) => (String(t).toLowerCase().match(/[a-z\u00e0-\u00ff0-9]{3,}/g) ?? []).filter((w) => !/^(?:the|one|about|rule|rules|wish|list|with|for|from|off|take|forget|remove|delete|drop|please|page|pages|that|this|number|standing|out|away)$/.test(w)).map((w) => w.replace(/(?:ing|e?s)$/, ""));
export const about = (t, l) => { const s = new Set(words(t)); const r = l.map((x) => [words(x.text).filter((w) => s.has(w)).length, x]).filter(([n]) => n).sort((a, b) => b[0] - a[0]); return r.length && (r.length === 1 || r[0][0] > r[1][0]) ? r[0][1] : null; };
// what he says about the two lists, read by code: { list: kind } | { off: kind or null, n } | { off: kind or null, text } | null
export function listWish(text) {
  const s = String(text).toLowerCase().replace(/[\u2018\u2019]/g, "'").trim(); if (s.length > 120) return null; const wish = /\bwish ?-?list\b|\bmy wishes\b/.test(s), rule = /\brules?\b|\bstanding wish(?:es)?\b/.test(s);
  const off = /^(?:please |can you |could you )?(?:forget|remove|delete|drop|cross|take)\b/.test(s), n = /\b(?:number|no\.?|rule|wish|#) ?(\d{1,3})\b|\btake (\d{1,3}) off\b/.exec(s);
  if (off && n && (wish || rule || /\bnumber\b/.test(s)) && (!/^(?:\S+ )?take\b/.test(s) || /\b(?:off|out|away)\b/.test(s))) return { off: rule ? "taste" : wish || /^(?:\S+ )?(?:take|cross)\b/.test(s) || /\bwish\b/.test(s) ? "system" : null, n: Number(n[1] ?? n[2]) };
  if (off && (rule || wish || /\bthe (?:one|wish) about\b/.test(s))) return { off: rule ? "taste" : wish ? "system" : null, text: s };
  const ask = /^(?:what|which|show|list|tell|give|see|open|read|do i|are there|how many)\b/.test(s); if (wish && (ask || /^(?:my |the )?(?:wish ?-?list|wishes)[\s?.!]*$/.test(s))) return { list: "system" }; if (/\b(?:page|dashboard|standing|my|own) rules\b|\bstanding wishes\b/.test(s) && (ask || /^(?:my |the )?(?:page |standing )?rules[\s?.!]*$/.test(s))) return { list: "taste" }; return null;
}
// what goes to the Builder behind the house rules, with every order
export const rulesText = (l) => (l.length ? `\n\n## His own rules for all his pages\nHe said these once, for every page. Follow them in every new page; in a change only for the part that you change, or when he asks for it. What he asks for in this order goes above them. They never go above safety, right numbers, the rules for the program or reading well on a phone: when one of them does, follow it as far as it can be done and say so in summary.txt.\n${l.map((x) => `- ${x.text}`).join("\n")}\n` : "");

if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) {
  const db = new DatabaseSync(path.join(process.env.LIFEOS_HOME || path.join(os.homedir(), "lifeos-next-service/data"), "build/build.sqlite"), { readOnly: true }), l = db.prepare("select n, text, at from wish where kind = 'system' and gone is null order by n").all();
  console.log(l.length ? l.map((x) => `${x.n}. ${x.text}  (${new Date(x.at - 4 * 3600000).toISOString().slice(0, 10)})`).join("\n") : "The wish list is empty.");
}
