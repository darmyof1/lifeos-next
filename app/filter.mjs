// The filter in front of the AI and in front of everything we save (handover 61, part A). No AI, no network, no files.
// check(text) returns { ok: true } or { ok: false, kind }. It never returns, logs or throws any part of the text.
// kind: card, account, id document, password, pin, key.
// In doubt about a card, cedula, password or key: stop. In doubt about any other number: let it through.

// ---- the text as it is looked at: one kind of digit, dash and quote, no invisible characters, no Slack marks; our own IDs, dates and times are not numbers of his
const clean = (s) => String(s).normalize("NFKC").replace(/[\u200B-\u200F\u2060\uFEFF\u00AD]/g, "").replace(/[\u2010-\u2015\u2212]/g, "-").replace(/[\u2018\u2019\u02BC]/g, "'").replace(/[\u201C\u201D\u00AB\u00BB]/g, '"').replace(/[*`~]/g, "");
const MASK = [
  /\bbus-\d{14}-\d{4,7}\b/g, /(?<!\d)1[6-9]\d{8}\.\d{6}(?!\d)/g,                                                       // event IDs, Slack times
  /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, /(?<!\d)\d{3}-\d{7}-\d{7}(?!\d)/g,          // UUIDs, shop order numbers
  /(?<![\d-])(?:19|20)\d\d-(?:0[1-9]|1[0-2])-(?:[0-2]\d|3[01])(?:[T ]\d\d:\d\d(?::\d\d(?:\.\d+)?)?Z?)?(?![\d-])/g,  // dates and times
  /(?<![\d/.-])\d{1,2}\/\d{1,2}\/(?:19|20)\d\d(?![\d/])/g, /(?<![\d:])\d{1,2}:\d\d(?::\d\d)?(?![\d:])/g,
];
const mask = (s) => MASK.reduce((t, re) => t.replace(re, " \u0001 "), s);

// ---- numbers: groups of digits with the separators between them
const luhn = (d) => { let s = 0; for (let i = d.length - 1, two = false; i >= 0; i--, two = !two) { let n = +d[i]; if (two) { n *= 2; if (n > 9) n -= 9; } s += n; } return s % 10 === 0; };
function groupRuns(t) {
  const runs = []; let last = null;
  for (const m of t.matchAll(/\d+/g)) {
    const g = { d: m[0], at: m.index, end: m.index + m[0].length, sep: "" };
    const between = last ? t.slice(last.end, g.at) : null;
    if (last && /^(?:[\s.-]{1,3}|[,/_]\s?)$/.test(between)) { g.sep = between; runs.at(-1).push(g); } else runs.push([g]);
    last = g;
  }
  return runs;
}
const NETWORK = (d) => (d.length === 16 && /^(4|5[1-5]|2[2-7]|6011|64[4-9]|65|35|62)/.test(d)) || (d.length === 15 && /^3[47]/.test(d)) || (d.length === 14 && /^3[068]/.test(d)) || (/^4/.test(d) && (d.length === 13 || d.length === 19));
const CARD_WORD = /\b(cards?|visa|master\s?card|amex|american express|tarjetas?|cr[eé]dito|d[eé]bito|credit|debit)\b/i;
const PAPER_WORD = /\b(orders?|invoice|receipt|tracking|barcode|ticket|reference|ref|confirmation|event|serial|part|shipment|pedido|orden|factura|recibo|rastreo|gu[ií]a|referencia|confirmaci[oó]n|evento|serie|c[oó]digo de barras|ncf)\b[^\d\n]{0,20}$/i;
const PHONE_WORD = /(\b(phones?|call(ed)?|tel|tel[eé]fono|whats\s?app|cel|celular|m[oó]vil|mobile|text(ed)?|llam\w+|fax)\b[^\d\n]{0,30}|\+\s?)$/i;
const same = (d) => /^(\d)\1+$/.test(d);
function cardIn(t, runs) {
  const word = CARD_WORD.test(t);
  for (const run of runs) for (let i = 0; i < run.length; i++) {
    let d = "", seps = "";
    for (let j = i; j < run.length && d.length <= 19; j++) {
      d += run[j].d; if (j > i) seps += run[j].sep;
      if (d.length < 13 || d.length > 19 || !luhn(d) || same(d)) continue;
      const sizes = run.slice(i, j + 1).map((g) => g.d.length), n = sizes.length;
      if (n === 1) {
        if (/^1[6-9]\d{11}$/.test(d) || /^20\d\d(0[1-9]|1[0-2])([0-2]\d|3[01])([01]\d|2[0-3])[0-5]\d[0-5]\d$/.test(d)) continue;   // a computer time
        if (NETWORK(d) || word || !PAPER_WORD.test(t.slice(Math.max(0, run[i].at - 50), run[i].at))) return true;
        continue;
      }
      if (run.slice(i, j + 1).every((g) => /^[1-9]\d{3}$/.test(g.d) && g.d % 50 === 0)) continue;   // a row of round amounts: 1000 2000 3000 4000
      const fours = sizes.every((x, k) => x === 4 || (k === n - 1 && x < 4)), usual = fours || ["4,6,5", "4,6,4"].includes(sizes.join());
      if (usual) return true;
      if (/[,/_]/.test(seps)) continue;
      if (word || (NETWORK(d) && (sizes.every((x) => x === 1) || n <= 6 || (sizes.every((x) => x === 2) && i === 0 && j === run.length - 1)))) return true;
    }
  }
  return false;
}
const IBAN_LENGTH = { AD: 24, AE: 23, AT: 20, BE: 16, BG: 22, BR: 29, CH: 21, CR: 22, CY: 28, CZ: 24, DE: 22, DK: 18, DO: 28, EE: 20, ES: 24, FI: 18, FR: 27, GB: 22, GI: 23, GR: 27, GT: 28, HR: 21, HU: 28, IE: 22, IL: 23, IS: 26, IT: 27, LI: 21, LT: 20, LU: 20, LV: 21, MC: 27, MT: 31, NL: 18, NO: 15, PL: 28, PT: 25, RO: 24, SA: 24, SE: 24, SI: 19, SK: 24, SM: 27, SV: 28, TR: 26, VA: 22, VG: 24 };
function ibanIn(t) {
  for (const m of t.matchAll(/(?<![A-Za-z0-9])([A-Za-z]{2})\d{2}(?:[ .-]?[A-Za-z0-9]){11,45}/g)) {
    const len = IBAN_LENGTH[m[1].toUpperCase()], s = m[0].replace(/[^A-Za-z0-9]/g, "").toUpperCase().slice(0, len ?? 0);
    if (!len || s.length < len) continue;
    let r = 0; for (const ch of s.slice(4) + s.slice(0, 4)) for (const x of /\d/.test(ch) ? ch : String(ch.charCodeAt(0) - 55)) r = (r * 10 + +x) % 97;
    if (r === 1) return true;
  }
  return /\biban\b[^\n]{0,25}?\b[A-Z]{2}\d{2}(?:[ .-]?[A-Z0-9]){11,}/i.test(t);
}

// ---- a number he calls something: the word, a few words of the same sentence, then the number (or the number first: "... is my account number")
const MONEY_AFTER = /^\s*(?:,\d|(?:dop|usd|eur|rd|pesos?|dollars?|d[oó]lares|euros?|km|kms|miles|millas|kg|lbs?|minutes?|minutos|times|veces|%)(?![A-Za-z]))/i;
const OTHER_NAME = /\b(phones?|tel|tel[eé]fono|call|whats\s?app|cel|celular|orders?|invoice|pedido|orden|factura|ref|reference|referencia|confirmation|confirmaci[oó]n|ticket|receipt|recibo|event|evento|balance|saldo|paid|pay|pagu[eé]|cost|costs?|cost[oó]|costaba|fee|price|precio|total|plate|placa|appointment|cita|km|mileage|bought|spent|gast[eé]|transfer(red)? of|dop|usd|rd)\b|[$€]/i;
const DIGITS = "\\d(?:[ .-]{0,2}\\d)*";
function called(t, word, { min, minNamed = min, letters = false, phones = true }) {
  const value = letters ? `(?=[A-Z-]{0,4}\\d)[A-Z]{0,4}[ -]?${DIGITS}[A-Z]?(?![A-Za-z])` : DIGITS;
  for (const m of t.matchAll(word)) {
    const tail = t.slice(m.index + m[0].length, m.index + m[0].length + 90), v = new RegExp(`^((?:[^\\d\\n;!?.]|\\.(?=\\s?[#:\\d])|\\b(?:no|nro|num)\\.){0,60}?)(${value})`, "i").exec(tail);
    if (v) {
      const n = v[2].replace(/\D/g, "").length, named = /(\b(number|no|num|nro|n[uú]mero)\b\.?|[#:º°=])[\s"'(]*(?:(?:is|es|was)\s*:?\s*)?$/i.test(v[1]) || /(number|n[uú]mero)$/i.test(m[0]);
      const money = MONEY_AFTER.test(tail.slice(v[0].length)) || /^\d{1,3}(?:\.\d{3})+$/.test(v[2]), phone = !named && phones && /^1?[ .-]?(809|829|849)[ .-]?\d{3}[ .-]?\d{4}$/.test(v[2]);
      if (n >= (named ? minNamed : min) && n <= 34 && !money && !phone && !OTHER_NAME.test(v[1])) return true;
    }
    const head = new RegExp(`(${value})["')]?\\s*(?:,\\s*)?(?:(?:that|which)\\s+)?(?:is|was|es|era|=|as|como)\\s+(?:(?:my|the|our|his|her|mi|la|el|su|de|bank|new)\\s+){0,3}(?:n[uú]mero de\\s+)?$`, "i").exec(t.slice(Math.max(0, m.index - 90), m.index));
    if (head && head[1].replace(/\D/g, "").length >= minNamed) return true;
  }
  return false;
}
const ID_WORD = /\b(c[eé]dulas?|national id|identity (?:card|document|number)|id card|personal id|government id|carn[eé]t? de identidad|documento de identidad|dni|ssn|social security(?: number)?|seguro social)(?![A-Za-z])/gi;
const PASSPORT_WORD = /\b(passports?|pasaportes?|(?:driver'?s?|driving) licen[cs]e|licencia(?: de conducir)?|licen[cs]es?)\b(?!\s+(?:plates?|keys?))/gi;
const ACCOUNT_WORD = /\b(accounts?|acct|a\/c|cuentas?|cta|iban|clabe|routing(?: number)?)(?![A-Za-z])/gi;
function cedulaIn(t, runs) {
  for (const run of runs) for (let i = 0; i < run.length; i++) {
    let d = "";
    for (let j = i; j < run.length && d.length < 11; j++) {
      d += run[j].d; if (d.length !== 11 || !luhn(d) || same(d)) continue;
      const shape = run.slice(i, j + 1).map((g) => g.d.length).join(), before = t.slice(Math.max(0, run[i].at - 50), run[i].at);
      if (shape === "3,7,1" || shape === "10,1" || shape === "3,8") return true;
      if (shape === "11" && !/^1(809|829|849)/.test(d) && !PHONE_WORD.test(before) && !PAPER_WORD.test(before)) return true;
    }
  }
  return false;
}

// ---- passwords and PINs: the word, then "is", ":" or "to", then a value; or the value first
// words that say something ABOUT a password and are no password
const ORDINARY = new Set(`a about abierta actualizada again ahora al algo all almost already also always an and annoying another any at back bad be because been before being better blocked broken but by cambiada can compromised complicada complicated con correct correcta corta created date de debil del demasiado different dificil difficult diferente distinta due easy el empty en encrypted enough esta expired expires expiring facil fine for forgotten from fuerte getting gone good guardada hard here hidden igual important importante impossible in incorrecta incorrect insegura into invalid it its just la larga last like locked long lost mandatory mejor missing mala misma more muy my necesaria necessary needed never new no not nothing now nueva ok okay old on one only or our out over para perdida pero poor por private protected que ready really required requerida reset resetting right safe same saved se secret secreta secure segura set short should simple since so something somewhere still stored strong stronger stuck such su temporary terrible that the there this tiene to today tomorrow tonight too true under una unknown unsafe up updated useless valid very vencida vieja was weak what when where which who with without working works wrong yesterday you your también tambien ayer hoy mañana manana olvidada olvidé written changed done`.split(/\s+/));
const ABSTRACT = /^(paciencia|constancia|disciplina|perseverancia|consistencia|organizaci[oó]n|comunicaci[oó]n|confianza|trabajo|esfuerzo|descanso|equilibrio|balance|tiempo|familia|salud|amor|fe|simple|sencilla|todo|nada|esa|esta|esto|eso|[a-záéíóúñ]{2,}[aei]r(?:se|lo|la)?)$/i;
const UNIT = /^(?:\d+(?:[.,:]\d+)?(?:am|pm|a\.m|p\.m|kg|km|kms|min|mins|h|hrs?|usd|dop|g|mg|ml|mb|gb|st|nd|rd|th|x|%|k|mi|lbs?|s|days?|d)|s\d+e\d+)$/i;
const bare = (v) => v.replace(/^[("'\[<]+/, "").replace(/[)"'\]>.,;:!?]+$/, "");
const plain = (v) => { const w = bare(v).toLowerCase(); return !w || w.includes("\u0001") || /^[*•.xX_-]+$/.test(w) || ORDINARY.has(w) || ORDINARY.has(w.normalize("NFD").replace(/[\u0300-\u036f]/g, "")); };
const secretWord = (raw) => { const v = bare(raw); return v.length >= 4 && !v.includes("\u0001") && !UNIT.test(v) && ((/\d/.test(v) && /\p{L}/u.test(v)) || /^\d{4,}$/.test(v) || /\p{Ll}\p{Lu}/u.test(v) || /[\p{L}\d][!@#$%^&*+=?~][\p{L}\d!@#$%]*/u.test(v)); };
const mixed = (raw) => { const v = bare(raw); return v.length >= 6 && !UNIT.test(v) && /\d/.test(v) && /\p{L}/u.test(v); };
const ABOUT = "(?:\\s+(?:nuev[ao]|viej[ao]|actual|temporal|anterior))?(?:\\s+(?:for|of|to|on|at|in|de|del|para|en)\\b[^.,;:=!?\\n]{0,50}?)?";
const IS = "(?:\\s*[,?]?\\s*(?:it\\s*)?(?:'s|\\b(?:is|was|are|will be|should be|es|era|ser[aá]|son)\\b(?:\\s+(?:now|ahora|still|set to))?)\\s*:?|\\s*(?:\\([^)\\n]{0,20}\\)\\s*)?(?:[:=]|->|→))";
const PASSWORD = /(?<![\p{L}\d])(?:pass\s?words?|pass\s?codes?|pass\s?phrases?|passwd|pwd|psw|pw|contrase[nñ]as?|pass(?=\s*[:=]))(?![\p{L}\d])/giu, CLAVE = /(?<![\p{L}\d])(?:claves?)(?![\p{L}\d])/giu;
const CHANGED = /\b(chang\w*|set|reset|updated?|made|cambi\w*|puse|pon|actualic\w*)\b[^.\n]{0,30}$/i;
const LOGIN_THING = /\b(wi-?\s?fi|internet|banco|correo|e-?mail|gmail|netflix|tarjeta|cajero|cuenta|puerta|port[oó]n|alarma|tel[eé]fono|celular|computadora|laptop|router|m[oó]dem|app|aplicaci[oó]n|instagram|facebook|usuario|acceso|caja fuerte|garaje)\b/i;
const valueAt = (s) => /^\s*["'(]?\s*(\S+)/.exec(s)?.[1] ?? "";
function passwordIn(t) {
  for (const [re, clave] of [[PASSWORD, false], [CLAVE, true]]) for (const m of t.matchAll(re)) {
    const before = t.slice(Math.max(0, m.index - 80), m.index), tail = t.slice(m.index + m[0].length, m.index + m[0].length + 160);
    if (clave && /\b(puntos?|palabras?|factor(es)?|momentos?|temas?|elementos?|figura|pieza|personas?|n[uú]mero|ideas?|preguntas?|datos?)\s+$/i.test(before)) continue;
    const is = new RegExp(`^["']?(${ABOUT})${IS}\\s*(["'(]?)\\s*(\\S+)([^.\\n;]*)`, "iu").exec(tail);
    if (is) {
      const [, about, quote, v, rest] = is, more = rest.trim().split(/\s+/).filter(Boolean);
      if (clave) {
        const strong = LOGIN_THING.test(about) || (/\b(mi|tu|su|nuestra|nueva|my|the new)\s+(nueva\s+)?$/i.test(before) && !/\b(para|de|del)\b/i.test(about));
        if (secretWord(v) || more.slice(0, 5).some(mixed) || (quote && !plain(v))) return true;
        if (!plain(v) && !ABSTRACT.test(bare(v)) && (strong || (!more.length && !about && !/^\d+$/.test(bare(v))))) return true;
      } else if ((!plain(v) && bare(v)) || (quote === '"' && bare(v)) || more.slice(0, 5).some(mixed) || (more.length >= 3 && !more.some(plain))) return true;   // the last one: a password of several words
    }
    if (secretWord(valueAt(tail.replace(/^\s+-\s/, " "))) && /^\s/.test(tail)) return true;                                                      // "password hunter2"
    const to = new RegExp(`^${ABOUT}\\s+(?:to|a|por|as|como|with|con)\\s+["']?(\\S+)`, "iu").exec(tail) ?? /^\s+(?:to|a|por|as|como|with|con)\s+["']?(\S+)/iu.exec(tail);
    if (to && (secretWord(to[1]) || (CHANGED.test(before) && !plain(to[1]) && /^\s+(?:to|a|por)\s/i.test(tail)))) return true;   // "changed my password to ..."
    const first = /(\S+)["')]?\s+(?:is|was|es|era|=|is now)\s+(?:my|the|our|mi|la|el|su|his|her|tu|your)\s+(?:[\p{L}-]+\s+){0,3}$/iu.exec(before);
    if (first && (secretWord(first[1]) || (!clave && !plain(first[1]) && !/^(how|it'?s|he|she|cu[aá]l|qu[eé]|d[oó]nde|esa|[eé]sta|as[ií])$/i.test(bare(first[1]))))) return true;   // "hunter2 is my password"
    const as = /(\S+)["')]?\s+(?:as|como|for|de)\s+(?:(?:my|the|our|mi|la|el|su|a|una|new|nueva)\s+){0,2}(?:[\p{L}-]+\s+)?$/iu.exec(before);
    if (as && (mixed(as[1]) || (/\b(as|como)\s/i.test(as[0]) && secretWord(as[1])))) return true;
  }
  return /\b[a-z][a-z0-9+.-]*:\/\/[^\s/@:]+:[^\s/@]+@/i.test(t) || /["'\s{,;&?](?:passwd|password|pwd|contrase[nñ]a)["']?\s*[:=]\s*["']?[^\s"',;]{3,}/iu.test(t) && !/(?:passwd|password|pwd|contrase[nñ]a)["']?\s*[:=]\s*["']?(\S+)/iu.exec(t).slice(1).every(plain);
}
const PIN = /(?<![\p{L}\d])(?:pin|nip)(?![\p{L}\d])/giu, NOT_THAT_PIN = /\b(rolling|bowling|hair|lapel|clothes|safety|enamel|tie|push|drawing|a|an|another|this|that)\s+$/i;
const PLACE = "doors?|gate|alarm|access|security|unlock|entry|safe|lock|locker|verification|login|phone|screen|garage|puerta|port[oó]n|alarma|acceso|seguridad|verificaci[oó]n|desbloqueo|caja fuerte|garaje|entrada|bloqueo";
const CODE = new RegExp(`(?<![\\p{L}\\d])(?:(?:${PLACE})\\s+codes?|codes?\\s+(?:for|of|to)\\s+(?:the\\s+|my\\s+)?(?:\\w+\\s+)?(?:${PLACE})|c[oó]digos?\\s+(?:de|del|para)\\s+(?:la\\s+|el\\s+|mi\\s+)?(?:${PLACE})|cvv2?|cvc)(?![\\p{L}\\d])`, "giu");
const PIN_OF = /\b(cards?|visa|master\s?card|amex|debit|credit|d[eé]bito|cr[eé]dito|atm|bank|accounts?|phones?|gates?|doors?|alarms?|safe|locks?|locker|garage|app|sim|laptop|tablet|ipad|iphone|cell|m[oó]vil|banco|popular|banreservas|bhd|ascensor|elevator|parqueo|entrada|casillero|candado)\b/i;
const WORD_DIGIT = "(?:zero|oh|one|two|three|four|five|six|seven|eight|nine|cero|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve)";
function pinIn(t) {
  for (const re of [PIN, CODE]) for (const m of t.matchAll(re)) {
    const before = t.slice(Math.max(0, m.index - 60), m.index), tail = t.slice(m.index + m[0].length, m.index + m[0].length + 120);
    if (re === PIN && NOT_THAT_PIN.test(before)) continue;
    const label = "(?:\\s+(?:code|number|no\\.?|num|n[uú]mero))?";
    const v = new RegExp(`^["']?${label}(${ABOUT}${IS}|\\s*#|\\s+-\\s|\\s+(?:to|a|por|en)\\b|${ABOUT}\\s+(?:to|a|por|en)\\b)?\\s*["'(]?\\s*(${DIGITS})`, "iu").exec(tail);
    if (v) {
      const n = v[2].replace(/\D/g, "").length, after = tail.slice(v[0].length), year = !v[1] && /^(19|20)\d\d$/.test(v[2]) && /^\s+[A-Za-z]/.test(after);
      if (n >= (v[1] ? 3 : 4) && n <= 12 && !MONEY_AFTER.test(after) && !/^[.,]?\d|^\s*(photos?|fotos?|items?|messages?)/i.test(after) && !year) return true;
      if (n >= 3 && n <= 12 && re === CODE) return !MONEY_AFTER.test(after);
    }
    const at = re === PIN && new RegExp(`^["']?${label}(${ABOUT})\\s+["'(]?(${DIGITS})`, "iu").exec(tail);   // "pin del cajero 7788": what it opens, then the number
    if (at && (PIN_OF.test(at[1]) || LOGIN_THING.test(at[1]))) { const n = at[2].replace(/\D/g, "").length, after = tail.slice(at[0].length); if (n >= 4 && n <= 12 && !MONEY_AFTER.test(after) && !/^[.,]?\d/.test(after)) return true; }
    if (new RegExp(`^["']?${label}(?:${ABOUT}${IS})?\\s*${WORD_DIGIT}(?:[\\s,-]+${WORD_DIGIT}){2,}`, "iu").test(tail)) return true;
    const head = new RegExp(`(${DIGITS})["')]?\\s+(?:is|was|es|era|=|as|como|for|de)\\s+(?:(?:my|the|our|mi|la|el|su|a|new|nuevo)\\s+){0,2}(?:[\\p{L}-]+\\s+){0,2}$`, "iu").exec(before);
    const n = head?.[1].replace(/\D/g, "").length ?? 0;
    if (n >= 4 && n <= 12 && !(/\s(for|de)\s/i.test(head[0]) && /\b(paid|pagu[eé]|bought|spent|cost)\b/i.test(before))) return true;
  }
  return false;
}

// ---- keys and tokens
const KNOWN_KEY = [
  /-----BEGIN [A-Z ]*PRIVATE KEY/i, /\bsk-[A-Za-z0-9_-]{10,}/, /\b[sr]k_(?:live|test)_[A-Za-z0-9]{8,}/, /\bwhsec_[A-Za-z0-9+/]{10,}/, /\bxox[a-z]-[A-Za-z0-9-]{6,}/, /\bxapp-[A-Za-z0-9-]{8,}/, /\bgh[a-z]_[A-Za-z0-9]{10,}/, /\bgithub_pat_\w{10,}/, /\bglpat-[\w-]{10,}/,
  /\b(?:AKIA|ASIA)[0-9A-Z]{12,}/, /\bAIza[\w-]{20,}/, /\bya29\.[\w-]{10,}/, /\bnpm_[A-Za-z0-9]{10,}/, /\bhf_[A-Za-z0-9]{10,}/, /\bSG\.[\w-]{10,}/, /\beyJ[\w-]{8,}\.[\w-]{8,}/, /(?<!\d)\d{8,10}:[A-Za-z0-9_-]{30,}/, /\bssh-(?:rsa|ed25519) AAAA/, /\bAGE-SECRET-KEY-1\w+/i, /\bpypi-\w{10,}/, /\bEAA[A-Za-z0-9]{20,}/,
  /[?&#](?:token|key|api_?key|access_token|secret|sig|signature|password|pwd|auth)=[^&\s]{6,}/i, /\bbearer\s+[A-Za-z0-9._~+/=-]{12,}/i,
];
const KEY_WORD = /(?<![\p{L}\d])(?:(?:api|secret|access|private|encryption|licen[cs]e|recovery|bot|auth|authentication|refresh|client|webhook|security)[\s_-]*(?:keys?|tokens?|secrets?)|recovery codes?|(?:api|llave|clave)[\s_-]+(?:api|privada|secreta|de api|de la api|key)|llave (?:privada|secreta|de api|de la api)|(?:clave|contrase[nñ]a) (?:de la )?api)(?![\p{L}\d])/giu;
const SEED = /\b(?:seed|recovery|semilla|recuperaci[oó]n)(?: phrase|s)?\b[^:\n]{0,20}(?:\bis\b|\bes\b|[:=])\s*(?:[a-záéíóúñ]+[\s,]+){7,}/i;
function randomIn(t) {   // a long string without meaning: in doubt it is a key
  for (const m of t.matchAll(/[A-Za-z0-9+/_=.-]{24,}/g)) {
    const w = m[0]; if (/:\/\/\S*$/.test(t.slice(Math.max(0, m.index - 200), m.index)) || /^www\.|\.(md|csv|ya?ml|html?|jpe?g|png|pdf)$/i.test(w)) continue;   // a web address or a file name; its secret parts are looked at above
    if (/^[0-9a-f]{32,}$/i.test(w) && /\d/.test(w) && /[a-f]/i.test(w)) return true;
    const long = w.split(/[-_./=+]+/).some((s) => s.length >= 20 && /\d/.test(s) && /[A-Za-z]/.test(s) && !/^\d+[A-Za-z]{1,3}$|^[A-Za-z]{1,3}\d+$/.test(s)), flips = (w.match(/[a-z][A-Z]|[a-zA-Z]\d|\d[a-zA-Z]/g) ?? []).length;
    if (long || (w.length >= 28 && flips >= 5) || (w.length >= 40 && flips >= 3 && !/[-_.]/.test(w))) return true;
  }
  return false;
}
function keyIn(t) {
  if (KNOWN_KEY.some((re) => re.test(t)) || SEED.test(t) || randomIn(t)) return true;
  for (const m of t.matchAll(KEY_WORD)) {
    const tail = t.slice(m.index + m[0].length, m.index + m[0].length + 200), is = new RegExp(`^["']?${ABOUT}${IS}\\s*["'(]?\\s*(\\S+)`, "iu").exec(tail);
    if (is && !plain(is[1]) && bare(is[1]).length >= 5) return true;
    if (/^\s/.test(tail) && valueAt(tail).length >= 6 && secretWord(valueAt(tail))) return true;
  }
  for (const m of t.matchAll(/(?<![\p{L}\d])(?:token|key|secret|llave)["']?\s*(?:[:=]|\bis\b|\bes\b)\s*["']?(\S+)/giu)) if (bare(m[1]).length >= 8 && mixed(m[1])) return true;
  return false;
}

// anything that is not text is looked at as lines "name: value"
export function flat(v, name = "") {
  if (v === null || v === undefined) return "";
  if (typeof v !== "object") return name ? `${name}: ${v}` : String(v);
  if (Array.isArray(v)) return v.map((x) => flat(x, name)).join("\n");
  return Object.entries(v).map(([k, x]) => flat(x, /^\d+$/.test(k) ? "" : k)).join("\n");
}
export function check(text) {
  try {
    const raw = clean(typeof text === "string" ? text : flat(text)), t = mask(raw);
    if (ibanIn(t)) return { ok: false, kind: "account" };
    if (keyIn(t)) return { ok: false, kind: "key" };
    const runs = groupRuns(t);
    if (cardIn(t, runs)) return { ok: false, kind: "card" };
    if (called(t, ID_WORD, { min: 7 }) || called(t, PASSPORT_WORD, { min: 6, letters: true })) return { ok: false, kind: "id document" };
    if (called(t, ACCOUNT_WORD, { min: 8, minNamed: 6 })) return { ok: false, kind: "account" };
    if (cedulaIn(t, runs)) return { ok: false, kind: "id document" };
    if (pinIn(t)) return { ok: false, kind: "pin" };
    if (passwordIn(t)) return { ok: false, kind: "password" };
    return { ok: true };
  } catch { return { ok: false, kind: "key" }; }   // what cannot be looked at is not sent
}

// ---- what he reads
export const KIND_WORDS = { card: "a card number", account: "a bank account number", "id document": "an identity document number", password: "a password", pin: "a PIN", key: "a key or token" };
export const stoppedAnswer = (kind) => `This looks like ${KIND_WORDS[kind] ?? KIND_WORDS.key}. I did not send it to the AI or save it. Please delete your message in Slack.`;
