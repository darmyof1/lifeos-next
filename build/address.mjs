// The address that stands in the links of the CIO (handover 73). His own setting, in a file outside the repo that only his user can read. It is never logged.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
export const SETTING = process.env.LIFEOS_BUILD_ENV || path.join(os.homedir(), ".config", "lifeos-next", "build.env");
// "http://pages:8471" -> { base, host }; null when it is no plain address (another scheme, a path, a user name, a space)
export function parseAddress(text) {
  const m = /^(https?):\/\/([a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*)(?::(\d{1,5}))?\/?$/i.exec(String(text ?? "")); if (!m || m[2].length > 253 || (m[3] && !(Number(m[3]) > 0 && Number(m[3]) < 65536))) return null;
  const scheme = m[1].toLowerCase(), port = m[3] && Number(m[3]) !== (scheme === "https" ? 443 : 80) ? ":" + Number(m[3]) : "", host = m[2].toLowerCase() + port; return { base: `${scheme}://${host}`, host };   // a browser leaves the normal port out
}
export function readAddress({ file = SETTING, log = () => {} } = {}) {
  let text; try { if (fs.statSync(file).mode & 0o077) { log("the address of the pages is not used: its file can be read by others"); return null; } text = fs.readFileSync(file, "utf8"); } catch (e) { if (e?.code !== "ENOENT") log("the address of the pages is not used: its file cannot be read"); return null; }
  const l = text.split("\n").map((x) => /^(?:export\s+)?LIFEOS_BUILD_ADDRESS=(.*)$/.exec(x)?.[1]).filter((x) => x !== undefined).at(-1)?.replace(/^(["'])(.*)\1$/, "$2"); if (!l) return null; const a = parseAddress(l); if (!a) log("the address of the pages is not used: it is not a plain address (http or https, a name, perhaps a port)"); return a;
}
if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) process.exit(parseAddress(process.argv[2]) ? 0 : 1);
