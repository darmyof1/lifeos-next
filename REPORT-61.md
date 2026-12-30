# REPORT-61: the filter and the log (stage 1, first part)
2026-12-29/30. About 1.5 hours of 5. About 0.45 USD of 1. Invented data only. Branch work61.
A, B and C are done. D point 1 was run twice. The last round is not fully green by the letter (see D), so the CEO decided about the test service: it was updated on 2026-12-30 with his typed yes. The five live agents were not touched.

## Numbers
| Part | Result |
|---|---|
| Unit tests | 324 of 324 (279 before) |
| B, a real process killed with SIGKILL at every step of a save, 5 times each, 5 kinds of save (before the last three repairs, which do not change how a save is written) | 2,595 kills, 0 wrong |
| C, the restart case, real model | 50 of 50, and 50 of 50 again on the final code |
| D, 40 requests / 15 purchases | 39 of 40 / 15 of 15 |
| D, hard cases / cases of handover 59 / fixes after the Slack test | 29 of 30 / 70 of 70 / 80 of 80 |
| Slack rehearsal (real model, fake Slack; before the last three repairs) | 4 of 4 |

## A. The filter
`app/filter.mjs`, no AI, no network. It works before the inbox is written, at the start of a turn, before anything goes into the history, on every tool result, and as the last gate in `callModel`. `validate.js` uses the same rules.
- Of a stopped message the inbox keeps place, time and kind. Tests search every file, the service log and the alerts for its words, also after a crash in the middle of a turn.
- My second list, 47 values that must stop and 50 ordinary texts: at first 7 values missed, now 2; no ordinary text was stopped.
- Known misses: "my login is bob / hunter22" (the word password is not there); a cedula with a WRONG check digit when the word cedula comes after it.
- Known false alarms: about 1 of 10 bare 11-digit numbers passes the cedula check by chance and is stopped; about 3 of 100 16-digit order numbers look like a card.
- Not looked at: the model's own encrypted reasoning (it is not readable). It is made only from text that passed.
- An edited Slack message is ignored, as before.

## B. The log
Way chosen: one save = its log lines are written, flushed and read back, THEN the database commits, both under the database's write lock. It is the simplest way because only one state is then possible after a stop: the log is ahead by at most one save. The next start takes over a complete save; half a save gets a "void" line and never counted. Each line has a number and a checksum, so a changed or removed line is found.
- "Saved" comes after the log, the database and the topic file, all flushed.
- Log not writable: nothing is stored, "Not saved", one alert. A topic file not writable: "Not saved yet ... I finish it by myself: do not send it again".
- The check of log against database: at every start and once a day, counts only, one alert per new difference, no repair.
- Rebuild: equal table by table for events, history, writes, notices and file marks, all columns. Not counted: `inbound` (the newest message ID per conversation, set again by each message), `calls` (tool statistics), `missing` and `meta` (what was already alerted, the place in the log). None of these is a record.
- Two things are taken away by code, never a confirmed line: the bytes of a log write that fails in the same call (full disk), and the start of a topic file line cut off by a stop (that file is a copy).
- The four faults of the handover: a test for each failed on the old code and passes now. Fault 2 looked different: the old log was mostly AHEAD of the database, and the next start never noticed.

## C. The restart case
Round 1 was scored 45 of 50. Cause: MY SCORER. The weights 71.0, 78.0 and so on are saved as "71 kg", and it looked for the text "71.0". The kept files, scored by value: 50 of 50. Rounds 2 and 3: 50 of 50 each. The loss seen once in handover 58 did not come back. Its cause stays unknown, because that evidence was not kept.

## D. The check round: every failure and its cause
Round 1 (before the last repairs): 40 of 40, 15 of 15, 30 of 30, cases 65 of 70, fixes 79 of 80.
1. "What happens if I approve ... later?", 3 of 5 wrong. The PROGRAM: empty dates from the model crashed the calendar view. An old fault that my new general error text made worse. FIXED, test first.
2. "Watched Arrow", 1 of 5 stored as a loose note. The MODEL. FIXED in code: a watched show needs its topic.
3. "I dropped Arrow", 1 of 5: the MODEL asked what he meant. As in REPORT-59. Not repaired; 5 of 5 in round 2.
4. A loose "(one hour)." above a Saved line, 1 of 5. FIXED.
Round 2, final code, two misses:
5. Request 38, "only slept 4.5 hours": saved, but no idea for a lighter day.
6. Hard case 2, run 5: saved once after two deliveries, but in ecommerce purchases and not in lifestyle.
For 5 and 6 I ran both messages 24 times on the old and on the new code. Idea given: 8 and 8. In lifestyle: 23 and 24. So this is the model's normal spread and not a loss. It also shows that the idea after a short night comes only 1 time in 3; the earlier 40 of 40 was luck there.
7. One new unit test failed now and then: it read a side file that SQLite had just removed. The TEST; fixed, then 42 of 42 under load.

## The test service (D point 2)
Dry run on a copy of its store and log: 31 events on both sides, order, states and written lines the same, no unreadable line, ONE difference in contents: a budget alert that the old code changed in the database without a log line. After the update this gives one phone alert and is not repaired.
Installed with the CEO's yes: only `lifeos-next` was restarted. Before and after: the same row counts in every old table (one new table, `meta`), the log file and the topic files byte for byte the same. The new check at the start found what the dry run found: 31 and 31 events, one difference in contents, nothing changed. A full copy from before the update is kept on the server. Not yet tried: a real Slack message on the new code.

## What differs from the handover
- The runs went side by side on separate scratch copies.
- One more repair: a line break inside a note made its line impossible to find again and would have blocked every later start.

## Not proven
- The filter and the new log against real Slack and a truly full disk of the server (full disks were simulated by failing writes).
- A power cut: flushing is tested, a real one is not.
- Private things in plain words: no filter can see them.
