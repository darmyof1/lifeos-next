// Ordinary item names: compare ignoring case and extra spaces; when a name is not found, offer the closest ones (never add different items together).
export const norm = (s) => String(s ?? "").toLowerCase().replace(/\s*\([^)]*\)\s*$/, "").trim().replace(/\s+/g, " ");
function lev(a, b) {
  const m = a.length, n = b.length; if (!m) return n; if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) { const cur = [i]; for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = cur; }
  return prev[n];
}
export function closest(name, names, max = 5) {
  const q = norm(name), seen = new Set(), out = [];
  for (const raw of names) {
    const n = norm(raw); if (seen.has(n)) continue; seen.add(n);
    const d = lev(q, n), tokens = q.split(" ").filter((t) => t.length > 2);
    const share = tokens.some((t) => n.includes(t));
    if (n.includes(q) || q.includes(n) || d <= Math.max(2, Math.floor(q.length * 0.3)) || share) out.push({ raw, d: n.includes(q) || q.includes(n) ? 0 : d });
  }
  return out.sort((a, b) => a.d - b.d).slice(0, max).map((x) => x.raw);
}
// nearly the same name: one holds the other, all its longer words, or only a few letters differ. "hot air balloon" is not "balloon pump".
export function nearly(name, other) {
  const a = norm(name), b = norm(other); if (!a || !b) return false; if (b.includes(a) || (a.includes(b) && b.length > 3)) return true; const l = a.split(" ").filter((w) => w.length > 2), have = b.split(" ");
  return lev(a, b) <= Math.max(2, Math.floor(a.length * 0.3)) || (l.length > 0 && l.every((w) => have.some((h) => h.includes(w) || lev(w, h) <= 1)));
}
