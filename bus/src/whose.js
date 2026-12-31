// Whose number is it? (handover 70, part 3) "Bruno weighs 22 kg" is not his weight. Read from HIS words: null means it is his own.
export const PET = /\b(?:pets?|dogs?|cats?|pupp(?:y|ies)|kittens?|birds?|parrots?|hamsters?|rabbits?|bunn(?:y|ies)|turtles?|fish|horses?|perr[oa]s?|gat[oa]s?|mascotas?)\b/i;
export const PERSON = /\b(?:person|wife|husband|son|daughter|mom|mum|mother|dad|father|parents?|brothers?|sisters?|friends?|baby|babies|kids?|child(?:ren)?|boys?|girls?|niece|nephew|grand\w+|uncle|aunt|cousins?|girlfriend|boyfriend|partner|fianc[eé]e?|boss|trainer|client|colleague|neighbou?r|roommate|espos[oa]|hij[oa]s?|mam[aá]|pap[aá]|herman[oa]s?|amig[oa]s?|novi[oa]|prim[oa]s?|t[ií][oa])\b/i;
const PET_TALK = /\b(?:vets?|veterinar\w*|leash|kibble|paws?|litter)\b/i, THINGS = /^(?:luggage|baggage|suitcase|bag|backpack|box|package|parcel|car|bike|laptop|furniture)$/i;
const NOBODY = new Set("waist pulse chest hips height sleep temperature pressure heart rate fat bmi arm arms leg legs reading result bodyweight weigh-in i me myself we us yo it that this there then now today yesterday tonight morning afternoon evening night week also just finally only again still weight scale doctor nurse says said have had has was were am been got and but so because when after before while monday tuesday wednesday thursday friday saturday sunday january february march april may june july august september october november december body self total average last first new current my the a an on at in of for with".split(" "));
const VERB = "(?:(?:now|only|just|already|still)\\s+)*(?:weighs|weighed|pesa|pes[oó]|measures|measured|mide|slept|sleeps|durmi[oó]|is\\s+(?:now\\s+)?(?:at\\s+)?(?=\\d))", KIND = "(?:weight|waist|height|pulse|sleep|temperature|chest|hips)";
const W = "[\\p{L}][\\p{L}-]*", first = (s) => { const m = /\d+(?:[.,]\d+)?/.exec(s); return m ? Number(m[0].replace(",", ".")) : null; };
// known: { pets: [names], others: [names] }. Returns null or { name, kind: "pet" | "other" | "unknown" }.
export function whose(message, value, known = { pets: [], others: [] }) {
  const s = String(message ?? "").replace(/[’]/g, "'"), has = (l, n) => l.find((x) => x.toLowerCase() === n.toLowerCase()), found = [];
  const add = (m, subject, rest) => { if (/^\s*(?:me|my|mi)\b/i.test(rest)) return; const v = first(rest.slice(0, 60)); if (value !== null && value !== undefined && v !== null && v !== Number(value)) return; found.push(subject.trim()); };
  for (const m of s.matchAll(new RegExp(`(?<![\\p{L}'])((?:${W}\\s+){0,2}${W})\\s+${VERB}`, "giu"))) add(m, m[1], s.slice(m.index + m[0].length));
  for (const m of s.matchAll(new RegExp(`(?<![\\p{L}'])((?:${W}\\s+){0,1}${W})'s\\s+(?:${W}\\s+)?${KIND}\\b`, "giu"))) add(m, m[1], s.slice(m.index + m[0].length));
  for (const m of s.matchAll(new RegExp(`\\b${KIND}\\s+(?:of|for|de)\\s+((?:${W}\\s+){0,1}${W})`, "giu"))) add(m, m[1], s.slice(m.index + m[0].length));
  for (const m of s.matchAll(new RegExp(`\\b(?:weighed|measured)\\s+((?:(?:my|the|our)\\s+)?${W})\\b\\s*[,:]`, "giu"))) add(m, m[1], s.slice(m.index + m[0].length));
  if (!/\b(?:i|myself|me)\b/i.test(s)) for (const p of known.pets) for (const m of s.matchAll(new RegExp(`(?<![\\p{L}])${p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*[:,-]?\\s*(?=\\d)`, "giu"))) add(m, p, s.slice(m.index + m[0].length));
  for (const subject of found) {
    const words = subject.split(/\s+/), last = words.at(-1); if (/^(?:he|she|él|ella|it|they)$/i.test(last)) {   // "took Bruno to the vet, he weighs 22 kg"
      const pet = known.pets.find((p) => new RegExp(`(?<![\\p{L}])${p}(?![\\p{L}])`, "iu").test(s)); if (pet) return { name: pet, kind: "pet" }; const names = [...s.matchAll(/(?<=[\p{L},]\s)\p{Lu}[\p{L}]+/gu)].map((m) => m[0]).filter((x) => !NOBODY.has(x.toLowerCase()));
      const w = PET.exec(s)?.[0] ?? PERSON.exec(s)?.[0]; if (names.length) return { name: names[0], kind: PET.test(s) || PET_TALK.test(s) ? "pet" : PERSON.test(s) ? "other" : has(known.others, names[0]) ? "other" : "unknown" }; if (w) return { name: w, kind: PET.test(w) ? "pet" : "other" }; if (/^it$/i.test(last)) continue; return { name: last.toLowerCase() === "he" ? "he" : "she", kind: "other" };
    }
    if (NOBODY.has(last.toLowerCase())) continue;
    const pet = words.map((w) => has(known.pets, w)).find(Boolean); if (pet) return { name: pet, kind: "pet" }; if (words.some((w) => has(known.others, w))) return { name: words.find((w) => has(known.others, w)), kind: "other" };
    const named = /^\p{Lu}/u.test(last) && words.length > 1 && (PET.test(subject) || PERSON.test(subject)); if (PET.test(subject)) return { name: named ? last : last.toLowerCase(), kind: "pet" }; if (PERSON.test(subject)) return { name: named ? last : last.toLowerCase(), kind: "other" };
    if (THINGS.test(last) || /^(?:the|my|our|a|an|this|that|el|la|mi)$/i.test(words.at(-2) ?? "")) return { name: last, kind: "other" };
    return { name: last.replace(/^./, (c) => c.toUpperCase()), kind: PET_TALK.test(s) ? "pet" : "unknown" };
  }
  return null;
}
