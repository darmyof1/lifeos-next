// oldfolder.mjs <empty folder> [lines] : an INVENTED old folder in all the forms the old writers and the old agents made, with the right answers known.
// With a number it gets that many more ordinary lines. As a module: make(dir, { extra }) returns the truth: totals, counts, the lines of every file.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { openStore } from "../bus/src/store.js";
import { createBus } from "../bus/src/bus.js";

export async function make(dir, { extra = 0 } = {}) {
  const S = (a, f) => path.join(dir, a, "state", f), put = (a, f, s) => { fs.mkdirSync(path.dirname(S(a, f)), { recursive: true }); fs.writeFileSync(S(a, f), s); }, more = (a, f, s) => fs.appendFileSync(S(a, f), s);
  const T = { DOP: { planned: 0, paid: 0, corrected: 0, returned: 0, spent: 0 }, USD: { planned: 0, paid: 0, corrected: 0, returned: 0, spent: 0 } }; let purchases = 0;
  const buy = (st, n, c = "DOP", spent = st === "paid" ? n : st === "returned" ? -n : 0) => { purchases += 1; T[c][st] += n; T[c].spent += spent; };
  // ---- the time before the bus: written by the agents
  put("clo", "topics.md", "# topics\nlifestyle | state/lifestyle.md | columns not read | 2026-10-20\n- tv shows | state/tv-shows.md | date, show, season, episode, run ID, event ID | 2026-11-14\n- vehicle parts | state/vehicle-parts.csv | date, part, vehicle, cost, note, event ID | 2026-11-15\n- ecommerce purchases | state/ecommerce-purchases.md | date, site, item, amount, order no, status, courier, tracking, note, run ID, event ID | 2026-11-20\n- books | state/books.md | date, title, author | 2026-11-20\n");
  put("cho", "topics.md", "# topics\nhealth plan | state/health-plan.md | columns not read | 2026-10-20\nbody measurements | state/body-measurements.md | date, time of day, measurement details, notes, run ID, event ID | 2026-11-01\n");
  fs.writeFileSync(path.join(dir, "cho", "topics.md"), fs.readFileSync(S("cho", "topics.md"))); fs.mkdirSync(path.join(dir, "cfo", "state"), { recursive: true }); fs.writeFileSync(path.join(dir, "cfo", "topics.md"), "budget | state/budget.md | columns not read | 2026-10-20\ninvestments | state/investments.md | date, fund name, kind, amount, running balance, run ID, event ID | 2026-10-20\n");
  put("clo", "lifestyle.md", [
    "# Lifestyle", "", "2026-10-21 | started watching The Bear | season 1 | coo-20261021-1010 | coo-20261021-1010-clo-01",
    "2026-10-22 | red kettle | planned | 1,450 DOP | coo-20261022-0900 | coo-20261022-0900-clo-01", "2026-10-25 | red kettle | paid | 1,400 DOP | coo-20261022-0900 | coo-20261022-0900-clo-01",
    "2026-10-26 | patio umbrella | paid | 3200 DOP | run: loop-20261026 | event ID: loop-20261026-clo-02",
    "2026-10-27 | café mug | paid | 250 DOP", "2026-10-27 | café mug | paid | 250 DOP",            // two real ones, without an ID
    "2026-10-28 | desk fan | paid | USD 35.50 | clo-20261028-1200 | clo-20261028-1200-clo-01",
    "- 2026-10-29 | board game | bought | RD$ 1,900 | clo-20261029-1200 | clo-20261029-1200-clo-01",
    "2026-10-30 | desk fan | returned | 35.50 USD | clo-20261030-1200 | clo-20261030-1200-clo-01 | refund of clo-20261028-1200-clo-01",
    "2026-10-31 | patio umbrella | corrected | 3000 DOP | run: loop-20261031 | event: loop-20261031-clo-01 | corrects loop-20261026-clo-02",
    "2026-02-31 | picnic basket | paid | 800 DOP", "paid the plumber 1500 pesos, he comes back in spring", "The garden gate squeaks; Mateo says to use grey graphite powder, not oil.",
    "Thoughts about the trip to Jarabacoa: rent the blue cabin of Doña Inés, the one with the wood stove", "| 2026-11-01 | hiking boots | size 43 | too tight |", "test-lamp | paid | 100 DOP", "2026-11-01 | test-cushion9 | paid purchase | 77 DOP | run: x | event: loop-x-clo-09",
    "2026-11-02 | wifi note | password: Mango77x | - | -", "   indented thought with trailing spaces   ", "2026-11-03: watered the ferns, repotted the lemon tree", "2026-11-04 | " + "a very long evening walk ".repeat(900) + "ending at the lighthouse | clo-20261104-1200-clo-01",
  ].join("\n") + "\n"); buy("planned", 1450); buy("paid", 1400); buy("paid", 3200, "DOP", 3000); buy("paid", 250); buy("paid", 250); buy("paid", 35.5, "USD"); buy("paid", 1900); buy("returned", 35.5, "USD"); buy("corrected", 3000); buy("paid", 800);
  put("cfo", "budget.md", [
    "# Budget", "2026-10-20 | weekly grocery budget | standing | 4,000 DOP | cfo-20261020-0800 | cfo-20261020-0800-cfo-01", "2026-11-05 | weekly grocery budget | 4,500 DOP | prices went up | cfo-20261105-0800 | cfo-20261105-0800-cfo-01",
    "2026-10-22 | red kettle | planned | 1,450 DOP | CLO | coo-20261022-0900 | coo-20261022-0900-clo-01", "2026-10-25 | red kettle | paid | 1,400 DOP | CLO | coo-20261022-0900 | coo-20261022-0900-clo-01",
    "2026-10-26 | patio umbrella (big) | paid | 3200 DOP | CLO | loop-20261026 | loop-20261026-clo-02", "2026-10-27 | café mug | paid | 250 DOP | CLO", "2026-10-27 | café mug | paid | 250 DOP | CLO",
    "2026-10-28 | desk fan | paid | USD 35.50 | CLO | clo-20261028-1200 | clo-20261028-1200-cfo-01", "2026-10-29 | board game | paid | 1,900 DOP | CLO | clo-20261029-1200 | clo-20261029-1200-clo-01",
    "2026-10-30 | desk fan | returned | 35.50 USD | CLO | clo-20261030-1200 | clo-20261030-1200-clo-01", "2026-10-31 | patio umbrella | corrected | 3000 DOP | CLO | loop-20261031 | loop-20261031-clo-01",
    "2026-11-06 | accountant visit | paid | 2,750.25 DOP | cfo-20261106-0800 | cfo-20261106-0800-cfo-01", "note: the bank closes early on Fridays",
  ].join("\n")); buy("paid", 2750.25);                                                             // no line break at the end
  put("cfo", "investments.md", "# Investments\n2026-10-20 | Fund Aurora | contribution | 10,000 DOP | 110,000 DOP | cfo-20261020-0900 | cfo-20261020-0900-cfo-01\n2026-11-20 | Fund Aurora | growth | 850 DOP | 110,850 DOP | cfo-20261120-0900 | cfo-20261120-0900-cfo-01\n");
  put("cho", "health-plan.md", "2026-10-23 | sleep | 7 hours | cho-20261023-0700 | cho-20261023-0700-cho-01\r\n2026-10-24 | left knee pain | after the stairs | cho-20261024-0700 | cho-20261024-0700-cho-01\r\n\r\n2026-11-02 | protein powder | paid | 2,300 DOP | cho-20261102-0700 | cho-20261102-0700-cho-01\r\n2026-11-09 | left knee pain | gone | cho-20261109-0700 | cho-20261109-0700-cho-01\r\n"); buy("paid", 2300);   // Windows line ends; its CFO line comes below without an ID
  more("cfo", "budget.md", "\n2026-11-02 | Protein Powder | paid | 2300 DOP | CHO");
  put("cho", "body-measurements.md", "# body measurements\n| date | time of day | measurement details | notes | run ID | event ID |\n|---|---|---|---|---|---|\n| 2026-11-03 | morning | weight 82.4 kg, waist 91 cm | after a run | cho-1 | cho-20261103-0700-cho-01 |\n| 2026-12-01 | morning | weight 81.7 kg, waist 90 cm | - | cho-2 | cho-20261201-0700-cho-01 |\n");
  put("clo", "tv-shows.md", "date | show | season | episode | run ID | event ID\n2026-11-14 | The Bear | 2 | 1 | clo-20261114-2000 | clo-20261114-2000-clo-01\n2026-11-15 | The Bear | 2 | 2 | clo-20261115-2000 | clo-20261115-2000-clo-01\n2026-11-15 | The Bear | 2 | 2 | clo-20261115-2100 | clo-20261115-2100-clo-01\n");
  put("clo", "vehicle-parts.csv", 'date,part,vehicle,cost,note,event ID\n2026-11-15,oil filter,Honda,650,"from the shop, behind the school",clo-20261115-1411-clo-01\n"2026-11-16","wiper blades","Honda","900","left one 24""\nright one 18""","clo-20261116-1411-clo-01"\n2026-11-17,spark plugs,Honda,1200,ordered by phone\n2026-11-17,spark plugs,Honda,1200,ordered by phone\n');
  put("clo", "ecommerce-purchases.md", "# Ecommerce purchases\nColumns: date | site | item | amount | order no | status | courier | tracking | note | run ID | event ID\n2026-11-20 | shop.example | phone case | 18 USD | 112-1234567-1234567 | delivered | DHX | - | - | clo-20261120-0900 | clo-20261120-0900-clo-01\n2026-11-21 | shop.example | usb hub | 950 | - | ordered | - | - | - | clo-20261121-0900 | clo-20261121-0900-clo-01\n"); buy("paid", 18, "USD"); buy("paid", 950);
  more("cfo", "budget.md", "\n2026-11-20 | phone case | paid | 18 USD | CLO | clo-20261120-0900 | clo-20261120-0900-clo-01\n2026-11-21 | usb hub | paid | 950 DOP | CLO | clo-20261121-0900 | clo-20261121-0900-clo-01\n");
  put("clo", "books.md", ""); put("clo", "ideas.txt", Buffer.from("An idea in old letters: a ni\xf1o's treehouse with a crow\xb4s nest\n", "latin1")); put("clo", "photo.jpg", Buffer.from([0xff, 0xd8, 0, 1, 2, 3, 0, 255])); put("clo", "bom.md", "\ufeff2026-11-22 | a file with a mark at its start | ok then\n");
  put("coo", "send-log-2026-11.md", "2026-11-14 10:10 | send | coo | clo | ok | coo-1\n2026-11-14 10:11 | ceo-message | coo channel | abcd1234\n");
  put("cos", "calendar-journal.md", "name | start | end | status | run ID | event ID | requested by\nCHO - Dentist - 11102026-0001 | 2026-11-10 09:00 | 2026-11-10 10:00 | written | cos-1 | cos-20261101-0900-cos-01 | CHO | privacy=high\nCLO - Boat trip - 12202026-0001 | 2026-12-20 08:00 | 2026-12-20 12:00 | written | cos-2 | cos-20261102-0900-cos-01 | CEO\nCHO - Dentist - 11102026-0001 | 2026-11-10 09:00 | 2026-11-10 10:00 | moved | cos-3 | cos-20261103-0900-cos-01 | CHO | privacy=high\nCHO - Dentist - 11122026-0001 | 2026-11-12 09:00 | 2026-11-12 10:00 | written | cos-3 | cos-20261103-0900-cos-01 | CHO | privacy=high\n");
  // ---- the time of the bus: the old store writes its lines into the same files
  fs.mkdirSync(path.join(dir, "bus"), { recursive: true }); let t = Date.parse("2026-12-01T10:00:00-04:00"); const store = openStore(path.join(dir, "bus", "bus.sqlite"), { now: () => t }), bus = createBus({ store, root: dir, now: () => t, wake: async () => ({ ok: true, text: "ok" }) }); let r = 0;
  const pub = async (p, from = "coo") => { t += 3 * 3600000; const x = await bus.publish(from, { request_id: "msg:c" + ++r, ...p }); if (!x.ok) throw new Error("invented store: " + x.error); return x.event_id; }, P = (item, status, amount, o = {}) => pub({ type: "purchase.recorded", item, status, amount, ...(["corrected", "refunded"].includes(status) ? {} : { owner: "clo" }), ...o });
  await P("green ladder", "planned", 5000); buy("planned", 5000); await P("green ladder", "paid", 4800); buy("paid", 4800, "DOP", 4650); await P("green ladder", "corrected", 4650); buy("corrected", 4650);
  await P("yoga block", "paid", 600, { owner: "cho" }); buy("paid", 600); await P("travel pillow", "paid", 22, { currency: "USD" }); buy("paid", 22, "USD"); await pub({ type: "owner.changed", item: "travel pillow", to_owner: "cho" }); await P("yoga block", "refunded", 600); buy("returned", 600);
  await pub({ type: "budget.set", item: "eating out", amount: 6000, period: "month" }); await pub({ type: "record.logged", owner: "clo", item: "guitar", note: "changed the strings, light gauge" }); await pub({ type: "record.logged", owner: "clo", topic: "tv shows", item: "The Bear", values: { show: "The Bear", season: "3", episode: "1" } });
  await P("test-rug", "paid", 999); await pub({ type: "ceo.asked", question: "CHO or CLO for the hammock?", options: ["CHO", "CLO"], pending: { item: "hammock" } }); await pub({ type: "calendar.requested", title: "Piano tuner", domain: "CLO", start: "2027-01-08 10:00" });
  const f = store.publish({ type: "purchase.recorded", from: "coo", to: "cfo", item: "lost parcel", status: "paid", follows: null, request_id: "msg:x", fields: { amount: 12345, currency: "DOP", owner: "clo" }, test: 0 }).event; store.setState(f.id, "failed", { reason: "no answer" });   // never recorded: not in the totals
  store.db.exec("drop table meta; drop table filestate; drop table missing; pragma wal_checkpoint(truncate)"); store.close();   // the old store had no such tables
  // ---- many ordinary lines
  const things = ["coffee", "bread", "bus ticket", "notebook", "lamp oil", "soap", "light bulb", "mangoes", "rope", "paint"], kinds = ["bench press", "squats", "rowing", "swimming"], day = (i) => new Date(Date.UTC(2024, 0, 1 + (i % 660))).toISOString().slice(0, 10), blocks = { l: [], b: [], h: [], g: [] }; let coffee = 0;
  for (let i = 0, n = 0; n < extra; i++) {
    const d = day(i), id = `clo-${d.replace(/-/g, "")}-${1000 + (i % 9000)}-clo-${String(i % 99).padStart(2, "0")}`, x = things[i % things.length], a = 40 + (i * 37) % 900;
    if (i % 3 === 0) { blocks.l.push(`${d} | ${x} | paid | ${a} DOP | run-${i} | ${id}`); blocks.b.push(`${d} | ${x} | paid | ${a} DOP | CLO | run-${i} | ${id}`); buy("paid", a); if (x === "coffee") coffee += a; n += 2; }
    else if (i % 3 === 1) { blocks.g.push(`${d} | ${kinds[i % 4]} | ${3 + (i % 3)} sets | ${8 + (i % 5)} reps | run-${i} | cho${id.slice(3).replace("clo", "cho")}`); n += 1; } else { blocks.h.push(`Day ${i}: walked ${2 + (i % 7)} km along the river, met neighbour number ${i}`); n += 1; }
  }
  if (extra) { more("clo", "lifestyle.md", blocks.l.join("\n") + "\n"); more("cfo", "budget.md", blocks.b.join("\n") + "\n"); put("cho", "workouts.md", blocks.g.join("\n") + "\n"); put("clo", "diary.md", blocks.h.join("\n") + "\n"); }
  for (const c of Object.values(T)) for (const k of Object.keys(c)) c[k] = Math.round(c[k] * 100) / 100;
  return { totals: T, purchases, coffee, stopped: ["clo/lifestyle.md:" + (1 + fs.readFileSync(S("clo", "lifestyle.md"), "utf8").split("\n").findIndex((l) => l.includes("Mango77")))] };
}
if (process.argv[1] && fileURLToPath(import.meta.url) === fs.realpathSync(process.argv[1])) { const [d, n] = process.argv.slice(2); if (!d || (fs.existsSync(d) && fs.readdirSync(d).length)) { console.error("give a new or empty folder"); process.exit(2); } console.log(JSON.stringify(await make(d, { extra: Number(n ?? 0) }), null, 1)); }
