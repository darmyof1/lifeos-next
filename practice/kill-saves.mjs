// kill-saves.mjs <case> <times> : kills a real save with SIGKILL at every step, <times> times each, starts again and compares log, database and files (handover 61, B). Invented data, temporary folders only.
import { killAll } from "../bus/tests/crash/cases.mjs";
const [name, times] = process.argv.slice(2), o = await killAll({ names: [name], reps: Number(times), workers: 1 });
console.log(JSON.stringify(o)); process.exit(o[name].wrong.length ? 1 : 0);
