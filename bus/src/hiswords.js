// Why something was not saved, in HIS words (handover 64, part 1): what is missing or wrong, never a field name, an owner code or a tool word.
// Every message of validate.js and of the bus stands here; one that only the agent can put right gets the last sentence.
export const OWN_FAULT = "I made a mistake with it. Say it once more, in other words";
const WHOSE = "does it belong to your health or to your life at home?";
const LIST = [
  [/looks like it holds a card number/, () => "it looks like a card number, a password or a code, so I left it out"],
  [/^missing item \(purchase/, () => "what did you buy?"], [/^missing status \(purchase|^status must be planned/, () => "is it paid or only planned?"], [/^missing amount/, () => "how much was it?"], [/^missing owner \(purchase|^owner must be clo or cho|^missing to_owner|^to_owner must be|^no owner given/, () => WHOSE],
  [/amount must be a number above 0/, () => "the amount must be more than zero"], [/^missing item \(budget/, () => "what is the budget for?"], [/^period must be/, () => "is it per week, per month or per year?"],
  [/^missing item \(owner\.changed/, () => "which purchase do you mean?"], [/^missing (item|owner) \(record|^nothing to record/, () => "what exactly should I write down?"],
  [/^missing name \(topic|the topic name may hold/, () => "how should the list be called? Letters and numbers only"], [/^missing (owner|fields)? ?\(topic|^missing (owner|name|fields) \(topic|^give 2 to 30 column|^give 1 to 28|a field name is 1 to 40|mark as required/, () => "which things should I note in this list?"],
  [/^field type must|is named twice|needs at least two choices/, () => "which things should I note in this list?"],
  [/^missing follows|no record fits his words/, () => "I do not find that record"], [/say which kind of records/, () => "all of which kind?"], [/^(\d+) records fit/, (m) => `${m[1]} records fit. Say which days`],
  [/^missing title/, () => "what is the appointment?"], [/^missing start|^start must look|^all_day entries need/, () => "on which day, and at what time?"], [/^end must look/, () => "when does it end?"], [/^end must (not be before|be after) start/, () => "it would end before it begins"],
  [/^missing (reason|ceo_words)|deletes need the CEO's approval/, () => "which entry should I delete?"],
  [/^no paid purchase of "([^"]*)"/, (m) => `I find no paid ${m[1]}`], [/^no purchase of "([^"]*)"/, (m) => `I find no purchase of ${m[1]}`], [/^"([^"]*)" is already with/, () => "it is there already"], [/a topic or file with that name already exists/, () => "a list with that name is there already"], [/already has the field "([^"]*)"/, (m) => `the list has ${m[1]} already`],
  [/^no calendar entry with event ID .* to move/, () => "I do not find that appointment"], [/^calendar entry .* is already deleted/, () => "it is deleted already"], [/^no current calendar entry/, () => "I do not find that appointment"], [/the log could not be written|it could not be written/, () => "it could not be written. Send it again later"],
  [/is in the past/, (m, p, r) => (r.passed ? "that time is over already. Which day do you mean?" : "which day do you mean?")], [/not the day he said/, () => "which day do you mean?"],
  // what he gave for one of his own things: the name is his word for it
  [/(?:^|: )([\w ()&'-]{1,40}) must be from (\S+) to ([\d.]+)/, (m) => `${m[1].trim()} goes from ${m[2]} to ${m[3]}`], [/(?:^|: )([\w ()&'-]{1,40}) must be one of ([^;]+)/, (m) => `${m[1].trim()} can be ${m[2].trim().replace(/, ([^,]+)$/, " or $1")}`], [/(?:^|: )([\w ()&'-]{1,40}) must be (?:a whole number|a number)/, (m) => `I need a number for ${m[1].trim()}`], [/(?:^|: )([\w ()&'-]{1,40}) must be a date/, (m) => `I need a day for ${m[1].trim()}`],
];
export function hisWords(error, params = {}, r = {}) { for (const [re, f] of LIST) { const m = re.exec(String(error ?? "")); if (m) return f(m, params, r); } return OWN_FAULT; }
export const and = (l) => (l.length < 2 ? l.join("") : `${l.slice(0, -1).join(", ")} and ${l.at(-1)}`);
const plainName = (n) => (/^at least one of/.test(n) ? "at least one number, for example the " + n.replace(/^at least one of /, "").split(",")[0] : /^(what|how|when|which|where|who)\b/i.test(n) ? n : "the " + n);
export const needWords = (missing) => and(missing.map(plainName));
export const askWords = (missing) => (missing.every((n) => /^(what|how|when|which|where|who)\b/i.test(n)) ? `${missing.map((n) => n.replace(/^./, (c) => c.toUpperCase())).join("? ")}?` : /^at least one of/.test(missing[0]) ? `Which number should I write down, for example the ${missing[0].replace(/^at least one of /, "").split(",")[0]}?` : `Which ${and(missing.map((n) => n.replace(/^(what|how|when|which|where|who) /i, "")))}?`);
