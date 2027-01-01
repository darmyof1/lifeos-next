// The exchange folder (handover 71): orders/ is written by Records only, results/ by the Builder only. Each side reads the other one as a stranger:
// only known names, only plain files, only up to a size, never through a link. A folder appears whole (it is renamed when it is complete).
import fs from "node:fs";
import path from "node:path";
export const EXCHANGE = process.env.LIFEOS_BUILD_EXCHANGE || "/srv/lifeos-build", ID = /^p\d{4,}-\d{2,}$/;
export function readPlain(file, max = 2e6) {   // text of a plain file, or null
  let fd; try { fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK); const st = fs.fstatSync(fd); if (!st.isFile() || st.size > max) return null; const b = Buffer.alloc(st.size); let at = 0; while (at < b.length) { const n = fs.readSync(fd, b, at, b.length - at, at); if (!n) break; at += n; } return b.subarray(0, at).toString("utf8"); } catch { return null; } finally { if (fd !== undefined) fs.closeSync(fd); }
}
export const readJson = (file, max) => { try { return JSON.parse(readPlain(file, max) ?? ""); } catch { return null; } };
const realDir = (p) => { try { return fs.lstatSync(p).isDirectory(); } catch { return false; } };
export const ids = (dir) => { try { return fs.readdirSync(dir).filter((n) => ID.test(n) && realDir(path.join(dir, n))).sort(); } catch { return []; } };
// the highest page number that any name in a folder holds, also of a note or a half-written folder (handover 72)
// The pages of a check have numbers from CHECKS on, so that the two desks never take the same one (handover 74)
export const CHECKS = 5000;
export const highest = (dir, check = false) => { const from = check ? CHECKS : 0; try { return Math.max(from, ...fs.readdirSync(dir).map((n) => Number(/^\.?p(\d{4,})-/.exec(n)?.[1] ?? 0)).filter((n) => n >= CHECKS === check)); } catch { return from; } };
// files: { "order.json": text, "sample-a/today.txt": text }. The other user may read them (group), nobody else.
export function putFolder(dir, id, files) {
  const to = path.join(dir, id); if (fs.existsSync(to)) return false; const tmp = path.join(dir, `.${id}.${process.pid}.tmp`), old = process.umask(0o027);
  try { fs.rmSync(tmp, { recursive: true, force: true }); fs.mkdirSync(tmp); for (const [n, t] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(tmp, n)), { recursive: true }); fs.writeFileSync(path.join(tmp, n), t); } fs.renameSync(tmp, to); return true; } finally { process.umask(old); fs.rmSync(tmp, { recursive: true, force: true }); }
}
export function putFile(file, text) { const tmp = `${file}.${process.pid}.tmp`, old = process.umask(0o027); try { fs.writeFileSync(tmp, text); fs.renameSync(tmp, file); } finally { process.umask(old); } }
