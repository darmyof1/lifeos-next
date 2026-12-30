// The three tool definitions (name, description, parameters) in ONE place: the OpenClaw plugin (index.js) and the own program (version C) use the same text.
const obj = (properties, required = []) => ({ type: "object", properties, required, additionalProperties: false });
const S = (description) => ({ type: "string", description });
export const TOOL_SPECS = {
  bus_publish: {
name: "bus_publish",
      description: "Send ONE event to the bus. Code checks it, stores it once, writes the lines or wakes the agent, and says whether it landed. Never say something is recorded unless this returns ok true and state done.",
      parameters: obj({
        type: S("record.logged, purchase.recorded, budget.set, calendar.requested, question.asked, owner.changed (a purchase belongs to another owner), topic.created (a new tracking topic), topic.field_added (a new optional field for a topic) or ceo.asked (leave a question for the CEO open)"),
        request_id: S("one id per CEO message; every event from that message uses the same one"),
        item: S("the thing: a name such as test-cushion9"), status: S("planned or paid (purchases)"), amount: { type: "number" }, currency: S("DOP unless said"),
        owner: S("clo or cho for purchases; cho, clo or cfo for records"), note: S("short text"), reason: S("why: a budget, or a delete a chief asks for"), to: S("target agent for a question"), question: S("the question"),
        title: S("calendar title (the plain title; code makes the entry name <DOMAIN> - <Title> - <MMDDYYYY>-<NNNN>)"), domain: S("calendar domain code: CHO health, CLO lifestyle, CFO finance, CFA family, CSO social, CCO career, CSP spirituality, CDO development; COO when there is none"), start: S("YYYY-MM-DD HH:MM"), end: S("YYYY-MM-DD HH:MM, optional for an appointment (code uses one hour and says so)"), moves: S("event ID of the calendar entry this one replaces"),
        delete_of: S("calendar.requested: the event ID of the calendar entry he wants deleted (bus_read view calendar)"), approved: { type: "boolean", description: "delete: he wrote approve and the event ID (code checks his message)" }, order: { type: "boolean", description: "delete: his words are an order to delete (code checks his message)" },
        block: S("busy only when the CEO's own words say so"), all_day: { type: "boolean", description: "true for whole days. start is the first day (YYYY-MM-DD). end is the LAST day as a plain YYYY-MM-DD (20 to 22 = three days), or midnight after the last day as YYYY-MM-DD 00:00 (2027-05-20 to 2027-05-21 00:00 = one day). No end = one day. The answer returns days, first_day and last_day: tell the CEO them." }, topic: S("the owner's topic from its topics list: for record.logged, and for a purchase that fits a topic file (for example an online purchase)"), ceo_words: S("the CEO's exact words, copied from his message: when block is busy, and for a delete"), private: { type: "boolean" }, new: { type: "boolean", description: "true only for a second real purchase of the same item" },
        values: { type: "object", description: "record.logged: the CEO's values by the topic's field name (or column name), from bus_read view topics; every value he gave, none he did not", additionalProperties: { type: ["string", "number"] } },
        fields: { type: "array", items: obj({ name: S("field name"), type: S("text, integer, number, choice or date"), required: { type: "boolean" }, choices: { type: "array", items: { type: "string" } }, min: { type: "number" }, max: { type: "number" }, unit: S("for a number, such as kg") }, ["name"]), description: "topic.created: the fields; topic.field_added: the one new field" },
        columns: { type: "array", items: { type: "string" }, description: "topic.created: the column names the CEO asked for (run ID and event ID are added by code)" }, name: S("topic.created: the topic's name"),
        to_owner: S("owner.changed: the new owner, cho or clo"), follows: S("an event ID: the purchase a refund, correction or move is about, when the item has more than one"), period: S("budget.set: week (default), month or year"),
        options: { type: "array", items: { type: "string" }, description: "ceo.asked: the answers offered" }, pending: { type: "object", description: "ceo.asked: the request to finish once the CEO answers (its fields)", additionalProperties: true },
      }, ["type"]),
  },
  bus_read: {
name: "bus_read",
      description: "Read the bus. view events (default), spent (sum of paid purchases, corrections and refunds counted, planned not: for one item, or without item for everything in a period from/to), calendar (current entries only), topics (an owner's topics with their column names), open (questions asked of the CEO that nobody closed, and proposals), search (every record, old and new, by words; newest first, count says how many match; from/to limit the dates) numbers (item sleep, or a number field such as weight: count, average, total, lowest, highest, first, newest, worked out by code; q = words the lines must hold, for example an exercise) or told. Test items (test- names) are left out unless you name one or set include_tests.",
      parameters: obj({ view: S("events, spent (one total per currency; with the single purchases and their dates), budget (the current budget per item, with what is spent, left or over in its period, the days left and the pace: use it, never an old line from search), numbers (a count, average, total or change: never work one out yourself), calendar, search, told (what the CEO last told an agent) or topics (agent = the owner)"), q: S("view search: the few words that must stand in the line, not a sentence"), agent: S("only events from or to this agent"), item: S("an item name"), status: S("planned or paid"), type: S("event type"), since_hours: { type: "number" }, include_tests: { type: "boolean" }, from: S("calendar, search, spent and numbers: from YYYY-MM-DD"), to: S("calendar, search, spent and numbers: to YYYY-MM-DD, that day included"), title: S("calendar entry name"), limit: { type: "number" } }),
  },
  bus_finish: {
name: "bus_finish",
      description: "Close an event that was sent to you, with a short result. Only the agent the event is for can close it. An open question for the CEO (view open) can be closed by any agent with the CEO's answer, wherever he gave it.",
      parameters: obj({ event_id: S("the event ID"), result: S("short result in plain words") }, ["event_id", "result"]),
  },
};
