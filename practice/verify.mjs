// verify58.mjs <bus db> <workspaces folder> : the bus's own read-back check on a scratch copy, as one line of JSON: lines missing, lines doubled, older lines changed. Never writes.
import { openStore } from "../bus/src/store.js";
import { createWriters } from "../bus/src/writers.js";
const [db, root] = process.argv.slice(2);
const store = openStore(db), w = createWriters({ store, root });
const r = w.verify();
console.log(JSON.stringify({ missing: r.missing.length, doubled: r.doubled.length, changed: (r.changed ?? []).length, checked: r.checked }));
store.close();
