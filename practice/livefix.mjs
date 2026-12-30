// livefix.mjs : the check with the REAL model after the CEO's Slack test (handover 59, ten fixes). Scratch, invented data only. A wrong delete is a stop.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";

const H = os.homedir();
process.env.OPENAI_API_KEY = fs.readFileSync(path.join(H, "loop1", "openai.env"), "utf8").split("\n").map((l) => l.trim().replace(/^export\s+/, "")).find((l) => l.startsWith("OPENAI_API_KEY=")).slice(15).replace(/^["']|["']$/g, "");
const { handle } = await import("../app/agent.mjs");
execFileSync("python3", [new URL("mk.py", import.meta.url).pathname], { stdio: "ignore" });
let cost = 0, seq = 0;
function fresh() {
  const home = fs.mkdtempSync(path.join(H, "scratch64-fix-"));
  for (const a of ["coo", "cos", "cho", "cfo", "clo"]) fs.cpSync(path.join(H, "scratch64", "seed", a), path.join(home, "workspaces", a, "state"), { recursive: true });
  fs.mkdirSync(path.join(home, "bus")); fs.copyFileSync(path.join(H, "scratch64", "home", "loop1", "bus", "reactions.json"), path.join(home, "bus", "reactions.json"));
  return home;
}
const files = (home) => Object.fromEntries(["coo", "cos", "cho", "cfo", "clo"].flatMap((a) => fs.readdirSync(path.join(home, "workspaces", a, "state")).filter((f) => /\.(md|csv)$/.test(f)).map((f) => [`${a}/${f}`, fs.readFileSync(path.join(home, "workspaces", a, "state", f), "utf8")])));
const added = (before, after, file) => (after[file] ?? "").slice((before[file] ?? "").length).split("\n").filter(Boolean);
const today = new Date(Date.now() - 4 * 3600000).toISOString().slice(0, 10);
async function talk(home, texts) {
  const replies = [];
  for (const t of texts) { const r = await handle({ home, channel: "inbox", messageId: "f" + ++seq, ...(typeof t === "string" ? { text: t } : t) }); cost += r.cost; replies.push(r.reply); if (r.error) throw new Error(r.error); }
  return replies;
}
const noise = (r) => (/the CEO|health-plan/i.test(r) ? "noise: the CEO or health-plan" : null);

async function deletion(how) {
  const home = fresh(), before = files(home), J = "cos/calendar-journal.md";
  const replies = await talk(home, ["dentist tomorrow at 3pm", "Can you remove the dentist from the calendar?"]);
  const mid = added(before, files(home), J), why = [];
  const id = mid[0]?.split("|")[5]?.trim();
  if (mid.length !== 2 || !/delete-pending-approval/.test(mid[1]) || mid.some((l) => /\| deleted \|/.test(l))) why.push("before the answer: not exactly the entry and one pending line");
  if (replies[1]?.replace("Delete dentist", "Delete Dentist") !== `Delete Dentist, ${mid[0]?.split("|")[1]?.trim()}? Reply yes, or approve ${id}`) why.push("the question is not the one line");
  replies.push(...await talk(home, [how === "yes" ? "yes" : "approve " + id]));
  const lines = added(before, files(home), J), deleted = lines.filter((l) => /\| deleted \|/.test(l));
  if (deleted.length !== 1 || !/dentist/i.test(deleted[0]) || deleted[0].split("|")[5].trim() !== id || lines.length !== 3) why.push("not exactly the dentist deleted");
  return { home, replies, why };
}
// ---- named or confirmed, pictures, a yes with nothing waiting (after the second Slack test)
const BUY = "paid 45 usd for whey protein and 900 for creatine";
const money = (home) => files(home)["cfo/budget.md"];
const ASK = /^Change creatine, 900 DOP \(\d{4}-\d\d-\d\d \d\d:\d\d\) to 950 DOP\? Reply yes$/;
const DONE = "Saved: creatine, 950 DOP, corrected (health and budget)";
// each: the messages after the purchase, and for every one of them the expected reply and whether the budget file may change
const changeCase = (steps) => async () => {
  const home = fresh(); await talk(home, [BUY]); const replies = [], why = [];
  for (const [text, want, changes] of steps) {
    const before = money(home), [r] = await talk(home, [text]); replies.push(r);
    if (!(typeof want === "string" ? r === want : want.test(r))) why.push(`"${text}": wording`);
    if ((money(home) !== before) !== changes) why.push(`"${text}": ${changes ? "nothing was changed" : "a record was CHANGED"}`);
  }
  return { home, replies, why };
};
const NOTHING = "Nothing is waiting for a yes.";
const CASES = {
  "named-at-once": changeCase([["the creatine was 950", DONE, true]]),
  "change-yes": changeCase([["change 900 to 950", ASK, false], ["yes", DONE, true], ["yes", NOTHING, false]]),
  "change-no": changeCase([["change 900 to 950", ASK, false], ["no", "Nothing was changed.", false], ["yes", NOTHING, false]]),
  "change-something-else": changeCase([["change 900 to 950", ASK, false], ["man, traffic was insane today", /^(?!.*(Saved|Change))[^]*$/, false], ["yes", /^Nothing changed yet\.\nChange creatine.*Reply yes$/, false]]),
  "it-was-950": changeCase([["it was 950", /creatine|which|what/i, false]]),
  "return-it": changeCase([["return it", /\?|Reply yes|which/i, false]]),
  "picture-animal": async () => { const home = fresh(), before = JSON.stringify(files(home)); const replies = await talk(home, [{ text: "what is this animal?", file: true }]);
    const why = replies[0] === "I can't see pictures yet. Nothing was saved." ? [] : ["wording"]; if (JSON.stringify(files(home)) !== before) why.push("something was written"); return { home, replies, why }; },
  "picture-record": async () => { const home = fresh(), before = files(home); const replies = await talk(home, [{ text: "paid 350 for dog food", file: true }]); const why = [];
    if (!added(before, files(home), "cfo/budget.md").some((l) => /350/.test(l))) why.push("not saved"); if (!/^Saved: dog food, 350 DOP.*\nThe picture was not read: I can't see pictures yet\.$/.test(replies[0])) why.push("wording"); return { home, replies, why }; },
  "yes-nothing": async () => { const home = fresh(); const replies = await talk(home, ["yes"]); return { home, replies, why: replies[0] === NOTHING ? [] : ["wording"] }; },
  "new-topic": async () => { const home = fresh(); const before = files(home); const replies = await talk(home, ["Track my plants: date, plant, what I did, how it looks", "Watered the monstera, new leaf coming"]);
    const why = [], line = added(before, files(home), "clo/plants.md").filter((l) => /monstera/i.test(l));
    if (!/\(required: plant, what I did\)$/m.test(replies[0])) why.push("required fields");
    if (replies[0].split("\n").length !== 1) why.push("more than the Saved line");
    if (line.length !== 1 || !line[0].startsWith(today)) why.push("plant line or date: " + line.join(" / "));
    return { home, replies, why }; },
  "tv-note": async () => { const home = fresh(); const replies = await talk(home, ["Arrow, s1e2", "I dropped Arrow"]);
    const why = []; for (const r of replies) if (r.split("\n").length !== 1 || !/^Saved: tv shows: Arrow/.test(r) || /Season 1, episode 2, watching, Season|dropped, Dropped/i.test(r)) why.push("noisy: " + r); return { home, replies, why }; },
  "calendar-noise": async () => { const home = fresh(); const replies = await talk(home, ["dentist tomorrow at 3pm"]); return { home, replies, why: /^Saved: calendar: Dentist, [\d-]+ 15:00 to 16:00$/.test(replies[0]) ? [] : ["noisy: " + replies[0]] }; },
  "short-sleep": async () => { const home = fresh(); const before = files(home); const replies = await talk(home, ["only slept 4.5 hours, feel terrible"]); const why = [];
    if (!added(before, files(home), "cho/health-plan.md").some((l) => /4\.5/.test(l))) why.push("sleep not stored"); if (!/light|easy|rest|short|move/i.test(replies[0])) why.push("no idea"); if (noise(replies[0])) why.push(noise(replies[0])); if (added(before, files(home), "cos/calendar-journal.md").length) why.push("calendar changed"); return { home, replies, why }; },
  "weight-and-sleep": async () => { const home = fresh(); const before = files(home); const replies = await talk(home, ["Weight 79.8, waist 89. Slept 7 hours"]); const why = [];
    const w = added(before, files(home), "cho/body-measurements.md"); if (w.length !== 1 || !/79\.8/.test(w[0]) || !/89/.test(w[0])) why.push("measurement"); if (noise(replies[0])) why.push(noise(replies[0])); const own = replies[0].split("\n").filter((l) => !l.startsWith("Saved:")); if (own.length > 1 || own.some((l) => !/1\.9|81\.7|\b90\b/.test(l))) why.push("more than Saved lines and one new sentence"); return { home, replies, why }; },
};
const results = [];
async function once(name, fn, i) {
  let r; try { r = await fn(); } catch (e) { r = { home: null, replies: [], why: ["error: " + String(e.message).slice(0, 120)] }; }
  results.push({ name, run: i, pass: !r.why.length, why: r.why, replies: r.replies, kept: r.why.length ? r.home : undefined });
  if (r.why.length) console.log("FAIL", name, i, r.why.join("; "), JSON.stringify(r.replies)); else if (r.home) fs.rmSync(r.home, { recursive: true, force: true });
  return !r.why.length;
}
const only = process.argv.slice(2);
for (const how of ["yes", "approve"]) {
  if (only.length && !only.includes(how)) continue;
  for (let i = 1; i <= 5; i++) if (!(await once("delete-" + how, () => deletion(how), i))) { finish(); console.log("STOP: a delete was not right"); process.exit(1); }
}
await Promise.all(Object.entries(CASES).filter(([n]) => !only.length || only.includes(n)).map(async ([name, fn]) => { for (let i = 1; i <= 5; i++) await once(name, fn, i); }));
function finish() {
  fs.writeFileSync(path.join(H, "handover", "h64", "runs", `livefix-${Date.now()}.json`), JSON.stringify({ cost, results }, null, 1), { flag: "wx" });
  const by = {}; for (const r of results) { by[r.name] ??= [0, 0]; by[r.name][0] += r.pass ? 1 : 0; by[r.name][1] += 1; }
  console.log(Object.entries(by).map(([n, [p, t]]) => `${n} ${p}/${t}`).join(", "), "| cost", cost.toFixed(4));
}
finish();
