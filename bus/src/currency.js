// The currency of an amount, read from HIS words (handover 70, part 2; the CEO, 2026-12-31). None named, "$" alone, "RD$", pesos: DOP. Everything else as he says it.
const WORD = "us\\s*dollars?|usd|dollars?|d[oó]lar(?:es)?|bucks|dop|pesos?|eur|euros?|gbp|us\\$|u\\$s?|rd\\$|\\$|€|£", BEFORE = "us\\$|u\\$s?|rd\\$|usd|dop|eur|gbp|\\$|€|£";
const code = (w) => { const s = w.toLowerCase().replace(/\s+/g, ""); return s === "$" ? null : /^(rd\$|dop|peso)/.test(s) ? "DOP" : /^(€|eur)/.test(s) ? "EUR" : /^(£|gbp)/.test(s) ? "GBP" : "USD"; };
const NUMBER = new RegExp(`(?:(?<![\\p{L}])(${BEFORE})\\s*)?(?<![\\d.,])(\\d{1,3}(?:,\\d{3})+(?:\\.\\d+)?|\\d+(?:\\.\\d+)?)(\\s*(?:k|mil)(?![\\p{L}]))?(?:\\s*(${WORD})(?![\\p{L}]))?`, "giu");
const LOOSE = /(?<![\p{L}\d])(us dollars|usd|dollars|d[oó]lares|eur|euros|dop|pesos|gbp)(?![\p{L}])/giu;
export const currencyWord = (s) => (new RegExp(`^(?:${WORD})$`, "iu").test(String(s ?? "").trim()) ? code(String(s).trim()) : null);
export const PLAIN_CURRENCY = { DOP: "pesos", USD: "US dollars", EUR: "euros", GBP: "British pounds" };
// his answer to "850 pesos or US dollars?": the one currency he names, or null
export function currencyAnswer(text) {
  const s = String(text ?? "").replace(/[’]/g, "'").replace(/\b(?:not|and not|no)\s+(?:in\s+)?(?:the\s+)?(?:us\s+|dominican\s+)?(?:pesos?|dollars?|d[oó]lares|usd|dop|euros?)\b/gi, " "); if (/\?/.test(s) || s.trim().split(/\s+/).length > 8 || /\b(?:love|like|hate|bought|paid|spent)\b/i.test(s)) return null;
  const l = [...new Set([...s.matchAll(new RegExp(`(?<![\\p{L}])(${WORD})(?![\\p{L}])`, "giu"))].map((m) => code(m[1])).filter(Boolean))]; return l.length === 1 ? l[0] : null;
}
// a price he wrote without a currency: what it is worth, so that the model can say that it doubts. Roughly: 60 pesos are one US dollar.
export function worthNote(text, money) {
  const s = String(text ?? ""); if (!money && !/\$|\b(?:paid|bought|buy|buying|spent|costs?|price|purchased?|ordered)\b/i.test(s)) return null;
  const l = [...new Set([...s.matchAll(NUMBER)].filter((m) => !(m[1] && code(m[1])) && !(m[4] && code(m[4])) && !/^\s*(?:%|:|am\b|pm\b|kgs?\b|lbs?\b|km\b|miles?\b|hours?\b|min|inch|cm\b|times\b|days?\b|weeks?\b)/i.test(s.slice(m.index + m[0].length))).map((m) => Number(m[2].replace(/,/g, "")) * (m[3] ? 1000 : 1)).filter((v) => v >= 5))].slice(0, 4); if (!l.length || new RegExp(LOOSE.source, "iu").test(s) || currencyAnswer(s)) return null;
  return `No currency was named, so it counts as pesos: ${l.map((v) => `${v} pesos are about ${v < 60 ? "less than 1" : Math.round(v / 60)} US dollar${v < 90 ? "" : "s"}`).join("; ")}. Only if nobody could buy this thing for so little, set currency_doubt true. An everyday price, or a cheap thing, is no doubt.`;
}
// texts: his messages, the newest first. Returns { currency, said: he named one } or null when the amount stands in none of them.
export function currencyOf(amount, texts) {
  let named = null;
  for (const text of texts) {
    const s = String(text ?? ""), l = [...s.matchAll(NUMBER)].map((m) => ({ at: m.index, end: m.index + m[0].length, value: Number(m[2].replace(/,/g, "")) * (m[3] ? 1000 : 1), cur: (m[1] && code(m[1])) || (m[4] && code(m[4])) || null }));
    const loose = [...new Set([...s.matchAll(LOOSE)].filter((m) => !l.some((x) => x.cur && m.index >= x.at && m.index < x.end)).map((m) => code(m[1])))], hit = l.filter((x) => Math.abs(x.value - amount) < 1e-9);
    if (hit.length) {
      const c = hit.find((x) => x.cur); if (c) return { currency: c.cur, said: true };
      const next = l[l.indexOf(hit[0]) + 1]; if (next?.cur && /^\s*(?:and|or|to|y|o|-|\/)\s*$/i.test(s.slice(hit[0].end, next.at))) return { currency: next.cur, said: true };   // "20 or 30 dollars"
      if (loose.length === 1 && !l.some((x) => x.cur)) return { currency: loose[0], said: true };   // "850, in dollars"
      return named ? { currency: named, said: true } : { currency: "DOP", said: false };
    }
    if (loose.length === 1) named ??= loose[0];   // "fifty dollars", or his answer "dollars"
  }
  return named ? { currency: named, said: true } : null;
}
