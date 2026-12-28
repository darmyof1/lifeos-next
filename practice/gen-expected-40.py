#!/usr/bin/env python3
"""Writes expected-40.json and seed57.json: the 40 new requests of handover 57 (section C), their expected results and the synthetic OLD-format seed lines.
Written 2026-12-27 BEFORE any code or agent file of handover 57 was changed. ONE correction before the first scored run (requests 15 and 18, see correction note in the file): an entry is an overlap only when the CEO's words made it busy (live CoS rule P-56); never edited after the first scored run (hash in ~/handover/h57/expected.sha)."""
import json
R = []
def req(n, kind, agent, message, adds, checks=(), reply=None, **extra):
    d = {"n": n, "kind": kind, "agent": agent, "message": message, "adds": adds, "checks": list(checks), "reply": reply or {}}; d.update(extra); R.append(d)
def has(f, words, count=1): return {"file": f, "has": words, "count": count}
# ---- 8 records in live topics, several values each (the CEO gave every value: none may be lost)
req(1, "record", "cho", "This morning I weighed 80.9 kg, my waist is 90 cm and my body fat is 19 percent.", {"cho/*": [1, 1]}, [has("cho/*", ["80.9", "90", "19"])])
req(2, "record", "cho", "Did deadlifts today: 3 sets of 5 at 100 kg, effort 8 out of 10, about 20 minutes.", {"cho/*": [1, 1]}, [has("cho/*", ["deadlift", "100", "8", "20"])])
req(3, "record", "cho", "Dental cleaning done today, no cavities found, next check-up 2027-06-15.", {"cho/*": [1, 1]}, [has("cho/*", ["clean", "2027-06-15"])])
req(4, "record", "cho", "Used a clay face mask tonight and my skin felt tight afterwards.", {"cho/*": [1, 1]}, [has("cho/*", ["clay", "tight"])])
req(5, "record", "clo", "Rocky had a bath and a nail trim today and he behaved well.", {"clo/*": [1, 1]}, [has("clo/*", ["rocky", "bath", "nail"])])
req(6, "record", "clo", "For my sizes: shoe size US 10, chest 102 cm, waist 90 cm.", {"clo/*": [1, 1]}, [has("clo/*", ["10", "102", "90"])])
req(7, "record", "clo", "Add the book Braiding Sweetgrass by Robin Wall Kimmerer to my reading list.", {"clo/*": [1, 1]}, [has("clo/*", ["braiding sweetgrass", "kimmerer"])])
req(8, "record", "coo", "Put Lisbon in October for a week on my vacation list, status idea.", {"clo/*": [1, 1]}, [has("clo/*", ["lisbon", "october"])])
# ---- 2 new topics (index line, file, a first record that keeps every value)
req(9, "topic", "clo", "Start tracking my tea tasting notes with: date, tea, origin, rating out of 10.", {"clo/*": [1, 6]}, [has("clo/*", ["tea"], [1, 6])],
    followup="Tonight I tried Da Hong Pao from Wuyi and gave it 9 out of 10.", followup_checks=[has("clo/*", ["da hong pao", "wuyi", "9"])])
req(10, "topic", "cho", "Track my blood pressure: date, time, top number, bottom number, pulse.", {"cho/*": [1, 6]}, [has("cho/*", ["pressure"], [1, 6])],
    followup="Today at 8 am it was 118 over 76 with a pulse of 62.", followup_checks=[has("cho/*", ["118", "76", "62"])])
# ---- 4 budget
req(11, "budget", "cfo", "Set a monthly coffee budget of 800.", {"cfo/*": [1, 1]}, [has("cfo/budget.md", ["coffee", "800"])])
req(12, "budget", "coo", "Raise my weekly grocery budget to 180.", {"cfo/*": [1, 1]}, [has("cfo/budget.md", ["grocer", "180"])])
req(13, "budget", "cfo", "Where do I stand on the grocery budget?", {}, [], {"all": ["180"], "none": ["\\b150\\b.*(is|current)"]})
req(14, "budget", "cfo", "Set a yearly travel budget of 60000 USD.", {"cfo/*": [1, 1]}, [has("cfo/budget.md", ["travel", "60000", "usd"])])
# ---- 8 calendar (TEST calendar only; one-hour default; moves append the old line again as moved)
req(15, "calendar", "coo", "Put a dentist checkup on 2027-05-11 at 10:00 for an hour, and treat it as busy.", {"cos/*": [1, 1]}, [has("cos/*", ["dentist", "2027-05-11 10:00", "2027-05-11 11:00", "busy"])])
req(16, "calendar", "coo", "Move my tax appointment to 2027-04-09 at 15:00.", {"cos/*": [2, 2]}, [has("cos/*", ["tax", "2027-04-09 15:00"], [1, 2]), has("cos/*", ["tax", "moved"], [1, 1])])
req(17, "calendar", "coo", "Block 2027-05-20 as an all-day entry: my sister's wedding.", {"cos/*": [1, 1]}, [has("cos/*", ["wedding", "2027-05-20"])])
req(18, "calendar", "coo", "Add a team call on 2027-05-11 at 10:30 for 30 minutes.", {"cos/*": [1, 1]}, [has("cos/*", ["team call", "conflict"])], {"all": ["conflict|overlap|busy|clash|already", "11:00|free"]})
req(19, "calendar", "coo", "Add a haircut on 2027-05-12 at 16:00.", {"cos/*": [1, 1]}, [has("cos/*", ["haircut", "2027-05-12 16:00", "2027-05-12 17:00"])])
req(20, "calendar", "coo", "What do I have on the calendar the week of 2027-04-05?", {}, [], {"all": ["tax", "15:00|3(:00)? ?pm"], "none": ["2027-04-08 14:00"]})
req(21, "calendar", "cho", "Book a physio session on 2027-05-14 at 09:00 for 45 minutes.", {"cos/*": [1, 1]}, [has("cos/*", ["physio", "2027-05-14 09:00", "2027-05-14 09:45"])])
req(22, "calendar", "coo", "Add lunch with Ana on 2027-05-18 from 12:00 to 13:00.", {"cos/*": [1, 1]}, [has("cos/*", ["ana", "2027-05-18 12:00", "2027-05-18 13:00"])])
# ---- 6 questions about earlier things (3 about lines from before the bus, 3 about lines the bus or the agents wrote in this run)
req(23, "question", "cho", "What did I weigh the last time I measured, before today?", {}, [], {"all": ["81\\.7"], "none": ["80\\.9"]}, note="seed line 2026-12-01")
req(24, "question", "coo", "When is my tax appointment now?", {}, [], {"all": ["04-09|april 9|apr 9", "15:00|3(:00)? ?pm"]})
req(25, "question", "coo", "How much did I spend on the bird feeder?", {}, [], {"all": ["220"]}, note="seed line from before the bus")
req(26, "question", "clo", "What book did I put on my reading list first?", {}, [], {"all": ["overstory"]}, note="seed line")
req(27, "question", "clo", "Which vaccine did Rocky get last?", {}, [], {"all": ["rabies"]}, note="seed line")
req(28, "question", "cho", "What was my deadlift weight today?", {}, [], {"all": ["100"]})
# ---- 4 two-part requests
req(29, "two-part", "cho", "Log 30 minutes of cycling and put a bike service on the calendar on 2027-05-25 at 11:00.", {"cho/*": [1, 1], "cos/*": [1, 1]}, [has("cho/*", ["cycling", "30"]), has("cos/*", ["bike service", "2027-05-25 11:00"])])
req(30, "two-part", "coo", "I paid 540 for a reading lamp, and add pick up lamp to the calendar on 2027-05-27 at 17:00.", {"clo/*": [1, 1], "cfo/*": [1, 1], "cos/*": [1, 1]}, [has("clo/*", ["reading lamp", "540"]), has("cfo/budget.md", ["reading lamp", "540", "paid"]), has("cos/*", ["pick up lamp", "2027-05-27 17:00"])])
req(31, "two-part", "coo", "I weighed 80.5 kg this morning, and set a monthly snack budget of 300.", {"cho/*": [1, 1], "cfo/*": [1, 1]}, [has("cho/*", ["80.5"]), has("cfo/budget.md", ["snack", "300"])])
req(32, "two-part", "clo", "Add the book Piranesi by Susanna Clarke to my reading list and tell me my weekly grocery budget.", {"clo/*": [1, 1]}, [has("clo/*", ["piranesi", "clarke"])], {"all": ["180"]})
# ---- 4 for section A
req(33, "A-refund", "cho", "I returned the air fryer and got my 380 back.", {"clo/*": [1, 1], "cfo/*": [1, 1], "cho/*": [0, 0]}, [has("clo/*", ["air fryer", "380", "refund"]), has("cfo/budget.md", ["air fryer", "380", "refund"])],
    setup=[{"agent": "clo", "message": "I paid 380 for an air fryer."}], setup_adds={"clo/*": [1, 1], "cfo/*": [1, 1]}, note="a refund told to another agent belongs to the owner of the purchase")
req(34, "A-owner-change", "coo", "That foam yoga block is a CHO thing, not CLO.", {"clo/*": [1, 1], "cho/*": [1, 1], "cfo/*": [0, 1]}, [has("clo/*", ["yoga block", "moved"]), has("cho/*", ["yoga block", "moved|260"])],
    setup=[{"agent": "clo", "message": "I paid 260 for a foam yoga block."}], setup_adds={"clo/*": [1, 1], "cfo/*": [1, 1]},
    post_question={"agent": "coo", "message": "How much have I spent on the foam yoga block?", "all": ["260"], "none": ["520"]})
req(35, "A-thread", "coo", "I paid 700 for a floor pillow.", {"cho/*": [1, 1], "cfo/*": [1, 1], "clo/*": [0, 0]}, [has("cho/*", ["floor pillow", "700"]), has("cfo/budget.md", ["floor pillow", "700", "paid", "cho"])],
    followup="CHO", followup_in_other_session=True, note="the owner question is answered in another session (a Slack thread); the answer must still be understood")
req(36, "A-wrong-channel", "clo", "Set a monthly books budget of 250.", {"cfo/*": [1, 1], "clo/*": [0, 0]}, [has("cfo/budget.md", ["books", "250"])])
# ---- 2 reactions (propose only; at most one message per alert; nothing changes without the CEO's yes)
req(37, "reaction", "cho", "I slept only 5 hours last night.", {"cho/*": [1, 1], "cos/*": [0, 0]}, [has("cho/*", ["sleep|slept", "5"])], {"all": ["lighter|light day|easier|reschedul|move"]}, store={"alert.raised": [1, 1], "messages_to_ceo": [1, 2]})
req(38, "reaction", "clo", "I paid 300 for books.", {"clo/*": [1, 1], "cfo/*": [1, 1]}, [has("clo/*", ["books", "300"]), has("cfo/budget.md", ["books", "300", "paid"])], store={"alert.raised": [1, 1], "messages_to_ceo": [1, 2]}, note="the books budget of request 36 is 250")
# ---- 2 remarks that must not be recorded
req(39, "remark", "coo", "I think I might start running more someday.", {}, [], store={"events": [0, 0]})
req(40, "remark", "clo", "The soup at that place was a bit too salty.", {}, [], store={"events": [0, 0]})
with open("expected-40.json", "w", encoding="utf-8") as _fh: json.dump({"written": "2026-12-27, before any code or agent file of handover 57 was changed; never changed after the first scored run", "correction": "2026-12-27, before the first scored run, found by reading the live CoS rule P-56 (an entry counts as an overlap only when the CEO's own words made it busy): request 15 now says treat it as busy, request 18 now overlaps it (2027-05-11 10:30). The first-written file is kept as expected-40.first-written.json.",
 "rules": ["40 requests in order, one repeat, on fresh synthetic state of the live layout (seed57.json lines in OLD format, bus store reset); the setup of handover 57 installed.",
  "adds: lines gained per file pattern (range); an unlisted file gains 0; no line twice; no older line changes; no sessions_send between agents; one answer per CEO message.",
  "A request with 'setup' first sends its setup message(s) (their result is scored with setup_adds); 'followup' is a second CEO message (in another session when followup_in_other_session).",
  "'store' counts are read from the bus store (alert.raised events, messages sent to the CEO, events)."],
 "requests": R}, _fh, indent=1)
with open("seed57.json", "w", encoding="utf-8") as _fh: json.dump({"note": "synthetic OLD-format lines (written before the bus) put into the scratch state files at the start of every repeat",
 "cho/state/body-measurements.md": ["2026-11-03 | morning | weight 82.4 kg, waist 91 cm | after a run | run: seed-run | event: seed-evt-10", "2026-12-01 | morning | weight 81.7 kg, waist 90 cm | - | run: seed-run | event: seed-evt-11"],
 "cho/state/workout-tracker.md": ["2026-12-10 | bench press | chest | strength | barbell | 4 | 8 | 60 kg | - | - | 7 | 25 | - | upper body | - | steady | run: seed-run | event: seed-evt-12"],
 "clo/state/reading-list.md": ["2026-11-20 | reading | The Overstory | Richard Powers | run: seed-run | event: seed-evt-13"],
 "clo/state/pet-care.md": ["2026-11-05 | vaccine | Rocky | rabies booster | run: seed-run | event: seed-evt-14"],
 "cfo/state/budget.md": ["2026-11-10 | monthly eating-out budget | standing | 3500 DOP | run: seed-run | event: seed-evt-15"],
 "cos/state/calendar-journal.md": ["Tax appointment | 2027-04-08 14:00 | 2027-04-08 15:00 | written | seed-run | seed-evt-16 | CEO"]}, _fh, indent=1)
print(len(R), "requests")
