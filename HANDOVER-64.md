# HANDOVER 64: five weak spots in the answers
From the planning chat, 2026-12-30. A repair round after reading `results/63/voices.md`. Invented data only.

## Limits
At most 0.75 USD of OpenAI credit and 2 hours of work. Tests first. Do not add anything else. The role files stay as they are, except where part 4 says so.

## 1. He must never see the inside of the machine
Seen: "Not saved: groceries: owner must be clo or cho (the chief that owns the item)", above the "Saved" line of the same purchase.
- When a later try in the same turn saved the same thing, the failed try is not shown to him. It goes to the service log, without content.
- When it really was not saved, the reason is in his words: what is missing or wrong, never a field name, an owner code or a tool word. Go through every message that `validate.js` can give, and test the list.
- A thing that was partly saved (the car repair is saved as a purchase, but the maintenance record needs the vehicle) reads: Saved first, then one question. No "Not saved" line for the part he is being asked about.

## 2. A new appointment is never booked in the past by accident
Seen: "Haircut on Saturday at 11 am" was first booked for a day a year ago, then moved. With a real calendar that would be two changes.
- Code refuses a new entry or a move whose start is before now, before anything is saved, and gives the model the right date to work with. Allowed only when his own words say that it is in the past.
- When he names a weekday, "today" or "tomorrow", code checks that the date fits these words (with "next Saturday" both readings are allowed; "this" and a plain weekday mean the coming one). It does not fit: refused in the same way.
- 20 wordings with weekdays, days before and after a new year, 2 runs each: right day, one line, no move.

## 3. "How was my week?" looks at the whole life
Seen: the COO answered only with money, although sleep, training and the calendar were there. The links between areas are the reason for this system.
- `bus_read` gets a view `week` (and the same for a month): worked out by code, one short block per area that has records: sleep (nights, average, short ones), training (count, kinds), body (first and last weight), money (per currency, budgets passed), calendar (what was, what comes), what he finished, what is open. An area without records is left out, except sleep and training: there it says that nothing was recorded.
- The COO answers in at most four short sentences or lines: one per area that matters, the most important first, and one next step. When sleep and training are both there, he looks at them together, and calls it a link, not a cause.
- The same question in another channel: that chief starts with his own area and names at most one other.

## 4. A chief is not a form
Seen: "what a day" got "OK."; the CLO and the COO have hardly anything of their own.
- To a chat remark: one short human sentence in the voice of the channel. Never only "OK", nothing is saved, no question unless it is natural. In `coo.md`, `Never: long explanations` stays; add that one short human sentence is right after a remark.
- After a plain fact the rule of 63 stays (silence is fine), with one more thing that counts as new: when something was finished, bought or done, what in his records waits next in the same area (the next book on the list, the next service of the car, the plants). Code finds it, the chief words it. Not more than once a day for the same waiting thing.
- A death, a loss or pain: a kind sentence first, no advice in the same breath. "The monstera died" and "My left knee hurts again" got only a Saved line. For pain that comes back or lasts, the CHO says that a doctor should look at it, once in seven days for the same thing.

## 5. The deletes he orders for everything
"Delete all my appointments" listed six questions, also for an old one in the past.
- More than three at once: one list, coming ones first, and one sentence that says how to approve all of this list ("approve all"), valid only as his next message, for exactly this list and only for calendar entries. Each one keeps its own line in the log.
- Past entries are not offered unless he asks for them.

## The check
1. All unit tests, the 40 requests in their channels, the 15 purchases, the cases of 59, the hard cases 6 x 2, the 24 short nights once.
2. The 40 voice messages again, plus these ten: how was my week (in all five channels), what a day, the monstera died, my knee hurts again, bought new tires, finished a book. All answers as they are in `results/64/voices.md`.
3. Green: install on the test service, restart only that, keep `STATUS.md` with his Slack steps up to date.

`REPORT-64.md`, one page. Then: **"64 READY"** and one line.
