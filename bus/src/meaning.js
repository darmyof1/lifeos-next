// meaning.js : the switch of handover 75, for a test run only. C_UNDERSTAND=off turns every rule off that reads in HIS words what he means (results/75/rules.md, group UNDERSTAND).
// The model then gives the meaning itself, as fields of its tool call, and code checks only whether that is possible. Without the switch nothing here is used.
export const understands = () => process.env.C_UNDERSTAND !== "off";

const S = (description) => ({ type: "string", description }), B = (description) => ({ type: "boolean", description });
export const MEANING = {   // the fields of bus_publish in a run without the rules
  replaces: S("event ID of the record (or renamed budget) this one takes the place of: give the whole new record"),
  sure: B("false when you guess which record he means: code asks him"),
  all_of: { type: "array", items: { type: "string" }, description: "record.takenback of many: all event IDs; code asks him once" },
  weekday: S("calendar: the weekday of start"), past: B("calendar: he tells of something that is over"),
  whose: S("a body number or sleep that is not his own, alone in its record: the name he gave, else \"wife\", \"the dog\""), pet: B("whose is a pet"),
  asks: { type: "string", enum: ["train", "rest", "other"], description: "his message also asks: whether to train, to skip or rest, or something else" },
  feels: { type: "string", enum: ["loss", "pain", "pain again"], description: "someone died or a loss; something hurts; it came back or lasts" },
  reminder: B("owner cos, always: true when he said \"remind me\" or \"don't let me forget\""), asked: B("topic.created: he asked for this list or said yes to it"),
};
export const MEANING_TEXT = `

## What he means (this section wins)
You decide what his words mean. A note under his message lists the last saves with their event IDs.
- He corrects or changes his mind about any record or budget ("actually X", "no, Y", "change that to Z"): publish with replaces. Only the amount of a paid purchase: status corrected, item and follows. "Also" is a new record.
- Take back: give follows, one call for each record.
- A time without a day is today when it is still to come, else tomorrow. Take days from the Coming list.
- Weight he lost or gained is not his weight: it goes in other.
- Pet or person? Only when his words and his pets do not tell: ask, save nothing. A name taken to the vet is a pet.
- An unsure plan: only offer to save it.
- A question or a doubt about deleting is no order.
`;
export const TOMORROW = "tomorrow ";   // stands before the first of the coming days
export const withMeaning = (spec) => ({ ...spec, parameters: { ...spec.parameters, properties: { ...spec.parameters.properties, ...MEANING } } });
// the words that this adds to what the model reads (at most 300, handover 75)
export const wordsAdded = () => [MEANING_TEXT, TOMORROW, ...Object.entries(MEANING).flatMap(([k, v]) => [k, v.description, ...(v.enum ?? [])])].join(" ").split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
