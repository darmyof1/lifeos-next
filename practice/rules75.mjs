// rules75.mjs : handover 75, the list of every pattern in app/ and bus/src/ that reads HIS words, made from the code itself: node practice/rules75.mjs > results/75/rules.md
// Each entry: group, file, where it begins, where it ends (both stand in the file; the end belongs to it), what it does, and in which way arm B goes without it.
import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url";
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), ".."), P = "PROTECT", U = "UNDERSTAND";
const L = [
  // ---- UNDERSTAND
  [U, "app/mind.mjs", "const LEAD = ", "return { to, from, strong };\n}", "changed mind: another name in the place of the last one (\"actually X\", \"no, Y\", \"not A but B\")", "field replaces"],
  [U, "app/mind.mjs", "// ---- another day, or the same time on another day", "timed: !!t };\n}", "changed mind: another day or time for the last calendar entry", "field replaces, weekday"],
  [U, "app/mind.mjs", "// ---- the new name in the place of the old one", "`Changed: ${e.item} to ${item}`);\n}", "which part of the last record the new words change (title, budget, pet, body part, left or right)", "field replaces with the whole new record"],
  [U, "app/mind.mjs", "const INSTEAD = (old) =>", "return { old: a, now: b };\n}", "changed mind in other words: the new record takes the place of the last one", "field replaces"],
  [U, "app/mind.mjs", "export const whoIs = ", "? \"me\" : null; };", "his answer to \"Who is Luna?\"", "the model asks and reads the answer"],
  [U, "app/mind.mjs", "const REMIND = ", "return what.replace(/^to\\s+/i, \"\");\n}", "a wish to be reminded, and the thing", "field reminder"],
  [U, "app/mind.mjs", "const SURE = ", "sure };\n}", "a choice or a plan, and the thing he chose", "the model saves it, or says that it did not"],
  [U, "app/mind.mjs", "export const SAVE_IT = ", "in the right list.` : null; }", "\"save it\" after a line \"Not saved\"", "the model"],
  [U, "app/back.mjs", "const POLITE = ", "|them|this)\\b/i;", "\"undo that\", \"put it back\", \"the last one\"", "record.takenback with follows"],
  [U, "app/back.mjs", "// last: his message before this one in this conversation", "Nothing was changed.\" };\n}", "which record \"undo that\" means", "record.takenback with follows; the last saves stand under his message"],
  [U, "app/back.mjs", "const NUM = ", "replace(/^min.*$/, \"min\");", "a corrected number, time, unit or currency as his next message (\"sorry, 860\"). One pattern is still used for an answer about the currency", "corrected with follows, or replaces"],
  [U, "app/back.mjs", "const reCur = ", "after ? \" \" + after : unit ? \" \" + unit : \"\"}`)] };", "the same: which value of the last record he corrects, and how", "corrected with follows, or replaces"],
  [U, "app/back.mjs", "// ---- \"was that saved?\"", "(for example the reading list).`;\n}", "a question whether something was saved or is known in another channel", "the last saves always stand under his message"],
  [U, "app/back.mjs", "// ---- a sentence that only lists kinds of things", "and what happened?\";", "a sentence that only names kinds of things", "the model"],
  [U, "app/program.mjs", "const CHANGE = ", "[\\s.!]*$/i;", "\"change 900 to 950\"", "corrected with follows"],
  [U, "app/program.mjs", "  // \"change 900 to 950\" (fix 7)", "r.reaction.proposal] : []);\n    }\n  }", "which purchase \"change 900 to 950\" means", "corrected with follows"],
  [U, "app/program.mjs", "  if (U && marker?.kind === \"who\"", "return finished({ says: [s] });\n  }", "his answer to \"Who is Luna?\"", "the model"],
  [U, "app/ideas.mjs", "export const asksToo = ", "take it easy|nap|cancel)\\b/i;", "he also asks something; he asks whether to train or to rest", "field asks"],
  [U, "app/ideas.mjs", "const LOSS = ", "\\bdead (?:battery|line)/i;", "a death or a loss", "field feels"],
  [U, "app/ideas.mjs", "const PAIN = ", "duele)\\b/i", "something hurts him", "field feels"],
  [U, "app/ideas.mjs", "LASTS = ", "otra vez)\\b/i;", "pain that comes back or lasts", "field feels"],
  [U, "app/voice.mjs", "export const isQuestion = ", "test(m ?? \"\");", "is his message a question", "field asks"],
  [U, "app/agent.mjs", "      else if (U && ceoMessage !== null && !out.says.length && (ORDER", "Say its name or its day.\";\n      }", "he asked to take something back and the model did nothing", "the model"],
  [U, "app/agent.mjs", "        const again = U && say?.confirm".trim(), "test(ceoMessage ?? \"\");", "is this message still about the question of before", "the model"],
  [U, "app/agent.mjs", "U && [\"week\", \"month\"].includes(args.view) && ", "test(ceoMessage ?? \"\")", "\"how much\" is a question for one number, not for the whole week", "the model"],
  [U, "bus/src/when.js", "// Which days do his own words mean?", "named: named && days.size > 0 };\n}", "which days he means (weekday, \"in two weeks\", \"the 5th\"). Partly still needed for a delete by its day", "field weekday; code checks that day and weekday fit"],
  [U, "bus/src/when.js", "// \"a meeting with boss at 10:30 am\"", "addDays(today, 1) };\n}", "a time without a day", "one sentence in the instructions"],
  [U, "bus/src/when.js", "// null when the start is fine", "Ask him which day he means.\"}` };\n}", "is the day of the entry the day he said", "fields weekday and past"],
  [U, "bus/src/whose.js", "export const PET = ", "  return null;\n}", "whose number it is: his, of a pet, a person or a thing", "field whose"],
  [U, "bus/src/bus.js", "  // ---- whose number is it? (handover 70, part 3)", "details }) {", "the names of his pets and people he spoke of. The names of pets are still used in arm B", "field whose"],
  [U, "bus/src/bus.js", "  function notHis(ev, message) {", "    return null;\n  }", "the same, for the record the model sent", "field whose"],
  [U, "bus/src/bus.js", "// \"lost 4 pounds\" is no weight", "said.slice(0, m.index))); };", "pounds he lost are not his weight", "one sentence in the instructions"],
  [U, "bus/src/bus.js", "    if (U && p.type === \"record.logged\" && p.owner === \"cos\"", "answer it\" };", "\"remind me the author\" is a question", "the model"],
  [U, "bus/src/bus.js", "!(U ? /\\b(track", "claro)\\b/i.test(ctx.ceoMessage)", "did he ask for a new list", "field asked"],
  [U, "bus/src/bus.js", "    // the topic of the online orders needs a sign", "ev.fields.topic = null;\n    }", "was it an online order", "the model gives the list"],
  [U, "bus/src/bus.js", "      if (U && def && ctx?.ceoMessage != null && ev.fields.values && def.fields.some", "[k]: \"planned\" };\n      }", "a show he goes with is a plan", "the model gives the status"],
  [U, "bus/src/topicdef.js", "const DATE_SAID = ", "\\d{1,2}\\/\\d{1,2}\\b/i;", "did he say a day at all", "code fills today when the model gives no date"],
  [U, "bus/src/topicdef.js", "export const saysPlan = ", "test(m);", "a plan (\"going with Fargo\")", "the model gives the status"],
  [U, "bus/src/topicdef.js", "  if (message !== null && understands()) for", "delete data[f.name];\n  }", "does a word of his stand behind the choice planned, finished or dropped", "the model gives the status"],
  [U, "bus/src/takeback.js", "const HESITATES = ", "take))\\b/i;", "a question or a doubt is no order to take back", "field sure, one sentence in the instructions"],
  [U, "bus/src/takeback.js", "  // His words decide. Returns", "error: \"no record fits his words\" };\n  }", "which record his words mean (name, day, amount, \"the last one\", \"all\")", "follows, all_of, sure"],
  [U, "bus/src/takeback.js", "// Which of these options do his words mean?", "best: top ? scored.filter((x) => x[1] === top).map((x) => x[0]) : [] };\n}", "the words and days that fit a record. Partly still needed for \"the second one\" after a question about a delete", "follows"],
  // ---- PROTECT
  [P, "app/filter.mjs", null, null, "secrets: passwords, cards, accounts, identity papers, keys. The whole file"],
  [P, "app/program.mjs", "export const PLAIN_YES = ", "don'?t)\\s*[.!]*\\s*$/i;", "a plain yes or no, and nothing else"],
  [P, "app/program.mjs", "const ONLY_APPROVE = ", "[\\s.!]*$/i;", "\"approve <ID>\""],
  [P, "app/program.mjs", "APPROVE_ALL = ", "export const listText", "\"approve all\", and \"delete my whole calendar\", which gives one list and one question"],
  [P, "app/program.mjs", "// ---- the model's own text (fixes 1 and 8)", "return { own, approval };\n}", "the lines \"Saved\" and \"Not saved\" come from code: the same words of the model are taken out (reads the model's text)"],
  [P, "app/program.mjs", "  // a yes: acts only as his very next message", "alone: false } };\n  }", "a yes works only for the one thing just asked"],
  [P, "bus/src/ceo.js", "// What the CEO's OWN message of this turn allows", "return day.length ? day : fit;", "approval and an order to delete, and the one calendar entry his order names"],
  [P, "bus/src/ceo.js", "// Do his words name THIS thing?", "score(o) < mine);\n}", "NAMED OR CONFIRMED (manifest: \"A change happens at once only if I name the thing\")"],
  [P, "bus/src/bus.js", "  // NAMED OR CONFIRMED", "Nothing was changed.`);\n    return null;\n  }", "the same: which change needs his yes"],
  [P, "bus/src/takeback.js", "// \"the second\", \"the 700 one\"", "? m.fits : null;\n}", "his answer to \"which one should I delete?\""],
  [P, "app/mind.mjs", "// numbers he wrote that stand in no record", ".join(\" and \")}.` : \"\"; }", "a number he wrote must stand in a record, else he is told"],
  [P, "app/voice.mjs", "// ---- numbers: what may stand in a sentence", "bad: [...new Set(bad)] };\n}", "a number in an answer must stand in his records or in his message"],
  [P, "bus/src/topicdef.js", "// Correction B: the numbers he said", "// values: what the agent sent by name", "the numbers and lengths of time he said: a required number must be one of them"],
  [P, "bus/src/bus.js", "    if (p.type === \"purchase.recorded\" && [\"paid\", \"planned\"].includes(p.status) && Number(p.amount) > 0", "say nothing else` }; }\n    }", "\"iphone 18\": the number in a name is no price"],
  [P, "bus/src/bus.js", "    if (ev.type === \"purchase.recorded\" && ev.status === \"paid\" && !ev.new && ctx?.ceoMessage != null && !ctx.confirmed && !numbersIn", "nothing was added\" };\n    }", "the same purchase told twice is saved once"],
  [P, "bus/src/bus.js", "      if (!ev.fields.required.length && !/\\b(nothing", "then publish again\" };", "a new list has required fields, unless he says none"],
  [P, "bus/src/currency.js", null, null, "the currency as he said it, and the question in doubt. The whole file"],
  [P, "bus/src/units.js", null, null, "the unit as he said it, and his answer about a unit. The whole file"],
  [P, "app/back.mjs", "// \"sorry, 860\" or \"sorry, 860 dollars\" before he answered which currency", "currency: cur } : null; }", "another amount as his answer to \"pesos or US dollars?\" (uses the pattern of a corrected number)"],
  [P, "bus/src/hiswords.js", null, null, "the words of a \"Not saved\" line (reads errors of code, not his words). The whole file"],
  [P, "app/agent.mjs", "export const asksForTests = ", "test(message ?? \"\");", "old test records are shown only when he asks for tests"],
  [P, "bus/src/numbers.js", "export function sleepHours(text) {", "  return null;\n}", "the hours of a night, read from a record"],
];
const count = (s) => (s.match(/(?<![\w)\]])\/(?![/*])(?:\\.|\[(?:\\.|[^\]\n])*\]|[^/\n\\])+\/[gimsuy]*(?=\s*[.,;)\]:?&|]|\s*$)/gm) ?? []).length + s.split("new RegExp(").length - 1;
const rows = L.map(([group, file, from, to, what, instead]) => {
  const s = fs.readFileSync(path.join(ROOT, file), "utf8"); let a = 0, b = s.length; if (from) { const f = from; a = s.indexOf(f); if (a < 0 || s.indexOf(f, a + 1) >= 0) throw new Error(`${file}: begin not found once: ${f}`); b = s.indexOf(to, a + f.length); if (b < 0) throw new Error(`${file}: end not found: ${to}`); b += to.length; }
  const t = s.slice(a, b), first = s.slice(0, a).split("\n").length; return { group, file, a, b, at: `${file}:${first}`, lines: t.split("\n").length, whole: /(^|\n)\s*$/.test(s.slice(0, a)) && /^(\n|$)|^\s*\/\//.test(s.slice(b)) ? t.split("\n").length : t.split("\n").length - 1, chars: t.length, patterns: count(t), what, instead };
});
for (const g of [U, P]) { const r = rows.filter((x) => x.group === g); for (const x of r) for (const y of r) if (x !== y && x.file === y.file && x.a < y.b && y.a < x.b) throw new Error(`two entries overlap: ${x.at} ${x.what} / ${y.what}`); }
const sum = (g, k) => rows.filter((x) => x.group === g).reduce((n, x) => n + x[k], 0), dirs = ["app", "bus/src"].flatMap((d) => fs.readdirSync(path.join(ROOT, d)).filter((f) => /\.m?js$/.test(f)).map((f) => path.join(ROOT, d, f))).map((f) => fs.readFileSync(f, "utf8"));
const all = { lines: dirs.reduce((n, s) => n + s.split("\n").length - 1, 0), chars: dirs.reduce((n, s) => n + s.length, 0), patterns: dirs.reduce((n, s) => n + count(s), 0) }, pct = (x, y) => `${Math.round((x / y) * 1000) / 10}%`;
const table = (g) => [`| Where | Patterns | Lines | What it reads |${g === U ? " Arm B has instead |" : ""}`, `|---|---|---|---|${g === U ? "---|" : ""}`, ...rows.filter((x) => x.group === g).map((x) => `| ${x.at} | ${x.patterns} | ${x.lines} | ${x.what.replace(/\|/g, "/")} |${g === U ? ` ${x.instead} |` : ""}`)].join("\n");
console.log(`# The rules that read his words (handover 75, part 1)
Made from the code by \`node practice/rules75.mjs\`. A pattern is one regular expression in the code. One line of this code can be long, so the characters are counted too.

## What could go if B wins
| | Lines | Patterns | Characters |
|---|---|---|---|
| All code of \`app/\` and \`bus/src/\` | ${all.lines} | ${all.patterns} | ${all.chars} |
| UNDERSTAND | ${sum(U, "whole")} (${pct(sum(U, "whole"), all.lines)}) | ${sum(U, "patterns")} (${pct(sum(U, "patterns"), all.patterns)}) | ${sum(U, "chars")} (${pct(sum(U, "chars"), all.chars)}) |
| PROTECT (stays) | ${sum(P, "whole")} | ${sum(P, "patterns")} | ${sum(P, "chars")} |

This is the most that could go. Some entries of UNDERSTAND are still used in part by a rule that stays; it is said there.
What B needs in their place: the function \`meant\` in \`bus/src/bus.js\`, \`bus/src/meaning.js\`, and two small functions in \`app/back.mjs\` (${(() => { const s = fs.readFileSync(path.join(ROOT, "bus/src/bus.js"), "utf8"), a = s.indexOf("  // ---- a run without the rules that read his words"), b = s.indexOf("  async function publish0(from, params, ctx) {"), m = s.slice(a, b), n = fs.readFileSync(path.join(ROOT, "bus/src/meaning.js"), "utf8"), k = fs.readFileSync(path.join(ROOT, "app/back.mjs"), "utf8"), c = k.slice(k.indexOf("// without the rules (handover 75)"), k.indexOf("// ---- a sentence that only lists kinds")); return `${[m, n, c].reduce((x, t) => x + t.trimEnd().split("\n").length, 0)} lines, ${[m, n, c].reduce((x, t) => x + count(t), 0)} patterns, ${m.length + n.length + c.length} characters`; })()}).

## UNDERSTAND: off in arm B and C
${table(U)}

## PROTECT: on in every arm
${table(P)}

## Where the border was not clear
- NAMED OR CONFIRMED (a change happens at once only when he names the thing) finds a record by his words, so it could be UNDERSTAND. The manifest has it as a permission, so it is PROTECT and stays on. In arm B a correction of what his message just before saved is done at once, as the CEO allowed on 2026-12-30.
- "Which one should I delete?" and his answer: PROTECT, because it ends in a delete. The same answer for a record that is only taken back is UNDERSTAND.
- Some rules in \`bus/src/bus.js\` read the record that the model wrote, not his message (a show he watched goes to tv shows, a book to the reading list, a weight to the body measurements). They are in neither group and stay on in every arm. Only the part that looked into his message is off in B.
- \`app/service.mjs\`, \`app/settings.mjs\`, \`bus/src/calendar.js\`, \`writers.js\`, \`store.js\`, \`dailylog.js\` and the importer have patterns, but for files, settings and lines, not for his words.`);
