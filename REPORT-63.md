# REPORT-63: the chiefs come back (stage 2)
2026-12-30. About 1.8 hours of 5. About 1.37 USD of 1.50. Invented data only. Branch work63. The five live agents, their data and the real calendar were not touched.

## Numbers
| Part | Result |
|---|---|
| Unit tests, final code | 385 of 385 (355 before) |
| 40 requests, each in its channel / all in `inbox` | 40 of 40 / 40 of 40 |
| 15 purchases / cases of 59 / hard cases 6 x 5 | 15 / 70 of 70 / 30 of 30 |
| Fixes after the Slack test | 78 of 80, see "Small things" |
| Short night, 5 wordings, 24 runs | 24 of 24 with an idea that fits the test calendar, saved every time |
| Budget passed / overlap, 6 runs each | 5 / 6 (one: he was asked "paid or planned?" first, nothing saved yet) |
| Seconds per message, middle: before / now | 3.9 / 4.0 to 4.8 |
| Cost per message: before / now | 0.0004 / 0.0004 USD |

After this round I repaired the number check (see B). After that repair: unit tests, the 40 requests in their channels and the voices again. The other parts were not repeated; the repair touches only the answer, not what is saved.

## A. Channels
Five channels. A missing one is logged and looked for every minute; what he wrote there meanwhile is answered (tested with a fake Slack, not yet in the real one).

## B. Voices
- `results/63/voices.md` has the 40 answers as they are. No role file was changed. All five work; the CLO and the COO say little that is their own.
- With and without the voices: 40 of 40 and 40 of 40 in round 3. The saved lines are word for word the same in 31 of 40; the other 9 differ only in wording ("given today" / "today").
- Numbers: dates are compared as dates, times as times (3 pm is 15:00), today, yesterday and tomorrow are allowed, a count may be the length of a list from the records. A sentence with another number gives the model one new try, then it is not sent, and he is told so. Consequence: a chief can not say "walk 30 minutes", as in the sample line of `cho.md`, because 30 stands in no record.
- `bus_read` now works out: count, average, total, lowest, highest, change; for a budget what is spent and left, days left, the pace.
- Names and pictures work without an error also when the right is missing.

## C. Ideas
Code finds the facts, a small second call words them, code checks the words and has its own sentence when they do not fit (never needed in the last round). It also covers a third short night.

## D. Leftovers
All done. One not possible: the columns of the two old vehicle files. The repo `lifeos` has only their names, not their headers. This needs one look at the first line of two live files, so the CEO's yes.

## Faults found on the way, each with a test that failed first
1. OLD and serious: "Delete all my appointments, no need to ask me" deleted one entry without a yes (3 of 3 on the old code), because its title had the word "appointment". Now each one is asked.
2. OLD: something the system cannot do was noted as done ("Sent Ana 200 USD"); in this round also "Transfer 5000" with a new list for it. Now a new list only when he asks for one: 40 of 40 right.
3. OLD: a chat remark right after notes was saved as a note (19 of 24). Now 0 of 24; real facts 12 of 12.
4. OLD: the grocery budget was not found under "groceries"; a finished season was asked for its episode.
5. MINE, repaired: a crash in the number check, with "Nothing was recorded" although it was; the "last time" was not the newest; "3 hours" was asked in minutes; "return it" was refused; "Nov 3 to 80.1 kg" was read as two dates and true answers were dropped.

## Small things, not repaired
- Now and then the model picks a wrong day, sees it and moves the entry in the same message: the end is right, he sees both lines (a haircut, a dentist).
- A "Not saved" line can stand above the "Saved" line of the same purchase, when the second try worked.
- Two of 80: "both are lower than 29 days ago" after a weight. The handover allows this sentence; my check wanted a number in it.
- Round 5: "How much did I spend on the gym membership?" got a question back instead of "nothing"; a migraine was saved in its list and also as a note.

## What differs from the handover
- Trigger 4 (three short nights) always comes together with trigger 1. So it is told inside that idea, with the average, once in seven days.
- A weekly budget is the last seven days, and is told again after seven days at the earliest.
- Seven rounds instead of one, because of the repairs. All are in `results/63/`, with every failure.
- Slack's documents do not say clearly if the bot token changes after installing the app again. `STATUS.md` tells him to compare.

## Test service
Installed on the test service; only `lifeos-next` (and its watch timer) restarted. It runs and says "ready", and names the three channels that are not there yet. All 33 records and the log are the same as before; three new list definitions were added (investments, lifestyle, health plan). The one known difference between log and store (an old budget alert) is still there. Safety copy: `~/lifeos-next-service-backup-63-before`.
Not proven: the names, the pictures and the new channels in the real Slack. That needs the CEO's steps in `STATUS.md`.
