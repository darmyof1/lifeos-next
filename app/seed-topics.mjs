// seed-topics.mjs <seed folder> : puts the topic definitions of app/topics into a synthetic state folder (<owner>/<slug>.topic.yaml). A topic the owner's index
// does not list yet gets its line there and an empty file with its header. Used to build scratch and test folders; never run on real state.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseDef, columnsFor } from "../bus/src/topicdef.js";

const only = process.argv.includes("--missing");   // --missing: only definitions that are not there yet; nothing that stands there is touched
const seed = path.resolve(process.argv[2]), from = path.join(path.dirname(fileURLToPath(import.meta.url)), "topics");
for (const owner of fs.readdirSync(from)) {
  for (const file of fs.readdirSync(path.join(from, owner))) {
    const slug = file.replace(/\.yaml$/, ""), text = fs.readFileSync(path.join(from, owner, file), "utf8"), def = parseDef(text), dir = [path.join(seed, owner, "state"), path.join(seed, owner)].find((d) => fs.existsSync(path.join(d, "topics.md")));
    if (!dir || (only && fs.existsSync(path.join(dir, slug + ".topic.yaml")))) continue;
    fs.writeFileSync(path.join(dir, slug + ".topic.yaml"), text);
    const index = path.join(dir, "topics.md"), have = fs.readFileSync(index, "utf8");
    const same = (s) => s.toLowerCase().replace(/[-_\s]+/g, " ").trim();   // an old index may say workout-tracker for workout tracker, or name the same file (handover 67)
    if (have.split("\n").map((l) => l.split("|")).some((c) => same(c[0].replace(/^-\s*/, "")) === same(def.name) || (c[1] ?? "").trim().replace(/^state\//, "") === slug + ".md")) continue;
    const cols = columnsFor(def);
    fs.appendFileSync(index, `${have.endsWith("\n") ? "" : "\n"}${def.name} | state/${slug}.md | ${cols.join(", ")} | 2026-11-01\n`);
    if (!fs.existsSync(path.join(dir, slug + ".md"))) fs.writeFileSync(path.join(dir, slug + ".md"), cols.join(" | ") + "\n", { flag: "wx" });   // a list that is there is never written over
  }
}
