// Shared constants: agents, types, who may request what (design section 6), owners and their files.
export const AGENTS = ["coo", "cos", "cho", "cfo", "clo"];
export const CHIEFS = ["cho", "cfo", "clo"];
export const TYPES = ["record.logged", "purchase.recorded", "budget.set", "calendar.requested", "question.asked", "owner.changed", "ceo.asked", "topic.created", "topic.field_added", "alert.raised", "record.takenback", "setting.changed"];
export const ITEM_STATUS = ["planned", "paid", "corrected", "refunded"];
// Owner file per owner agent (state folder of that agent).
export const OWNER_FILE = { cho: "health-plan.md", clo: "lifestyle.md", cfo: "budget.md" };
// Plain records (record.logged) go to the owner's record file; for the CFO that is the investments file.
export const RECORD_FILE = { cho: "health-plan.md", clo: "lifestyle.md", cfo: "investments.md", cos: "open-items.md" };   // cos: what is open and has no date (handover 70)
export const LIMITS = { retries: 2, wakeMs: 120000 };

// Who may request a record (design section 6). Returns null when allowed, else a short message.
export function mayRequest(from, type, owner) {
  if (!AGENTS.includes(from)) return "unknown sender";
  if (type === "calendar.requested" || type === "question.asked") return null;
  if (type === "topic.created") return from === owner || from === "coo" ? (["cho", "clo", "cfo"].includes(owner) ? null : "owner must be cho, clo or cfo") : `only ${owner}, or the COO for the CEO, may start a ${owner} topic`;
  if (type === "record.takenback") return from === "coo" ? null : "only the COO takes a record back, on the CEO's own words";
  if (type === "setting.changed") return from === "coo" ? null : "only the program keeps his settings, on his own words";
  if (type === "alert.raised") return from === "cos" ? "the CoS reacts to alerts, it does not raise them" : null;
  if (type === "ceo.asked") return null;   // every agent may leave a question for the CEO open on the bus
  if (type === "owner.changed") return from === "cos" ? "the CoS does not move purchases between owners" : null;   // the COO, the CHO, the CLO and the CFO may, on the CEO's words
  if (type === "purchase.recorded") return from === "coo" || CHIEFS.includes(from) ? null : "only the COO or a chief may record a purchase";
    if (type === "budget.set") return from === "cos" ? "the CoS does not set budgets: the CEO tells the COO, the CFO or a chief, who publishes it" : null;   // on the CEO's words (handover 57: no agent-to-agent message exists, so a chief that was told publishes it itself)
  if (type === "record.logged") {
    if (!owner) return "name the owner (cho, clo or cfo)";
    return from === owner || from === "coo" ? null : `only ${owner}, or the COO for the CEO, may log a ${owner} record`;
  }
  return "unknown type";
}
