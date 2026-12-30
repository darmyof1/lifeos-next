// rec.mjs <scratch home loop1 folder> : the start check of this repo's bus code in a second process (what a CLI agent run does at start), with the append slowed so two processes really overlap.
import fs from "node:fs"; import path from "node:path";
const L = process.argv[2]; const src = new URL("../bus/src/", import.meta.url).href;
const o = fs.writeSync; fs.writeSync = (...x) => { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 300); return o(...x); };
const { openStore } = await import(src + "store.js"); const { createWriters } = await import(src + "writers.js");
const store = openStore(path.join(L, "bus", "bus.sqlite"), { logDir: path.join(L, "bus", "log") }); const w = createWriters({ store, root: path.join(L, "workspaces") }); console.log("fixed", w.recover()); store.close();
