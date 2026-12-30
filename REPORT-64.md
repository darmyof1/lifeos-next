# REPORT-64: five weak spots in the answers
2026-12-30. About 40 minutes of 2 hours. 0.28 USD of 0.75. Invented data only. Branch work64. The five live agents, their data and the real calendar were not touched.

## Numbers
| Part | Result |
|---|---|
| Unit tests, final code | 399 of 399 (385 before) |
| 40 requests in their channels, twice / all in `inbox` | 40 and 40 / 40 of 40 |
| 15 purchases / hard cases 6 x 2 | 15 / 12 of 12 |
| Cases of 59 | 69 of 70; after the repair the group with the failure again: 30 of 30 |
| Fixes after the Slack test | 78 of 80, see "Small things" |
| 20 wordings of a day, before and after a new year, 2 runs each, two rounds | 159 of 160 with the right day, one line, no move. One: he was asked which December 31 |
| Short nights / budget passed / overlap | 24 of 24 / 6 of 6 / 6 of 6 |
| Seconds per message, middle / cost per message | 4.0 / 0.0004 USD (as before) |

After the last two repairs I ran again: unit tests, the 40 in their channels, 30 delete cases, dates, ideas, voices. Not again: purchases, hard cases, the 40 in `inbox`, the Slack fixes and 40 cases.

## What is new
1. **No inside of the machine.** A failed try that a later one puts right is not shown; the service log notes it without content. Every refusal has words of his own ("how much was it?"); a test goes through all of them in `validate.js` and the bus. What only the agent did wrong reads: "I made a mistake with it. Say it once more, in other words". Partly saved: Saved first, then one question.
2. **No booking in the past.** Code reads the day from his own words (weekdays, dates, "in two weeks", some Spanish) and refuses a wrong one before anything is saved. The model also gets the next seven days with their dates on every message; so a refusal was needed in only 3 of 160.
3. **The whole week.** `bus_read` has the views `week` and `month`. All five channels answer from it.
4. **Not a form.** A remark gets one human sentence, never only OK. After something finished or bought: what waits next, once a day for the same thing. Loss and pain: a kind sentence, checked by code for advice. The doctor sentence comes from code, once in seven days. `coo.md` has one new line; the other role files are unchanged.
5. **"approve all".** Four or more entries: one list, coming ones first, no IDs. It works only as his next message, in the same channel, for exactly that list. Each entry keeps its own log line. Past ones only when he asks for them.

## Faults found on the way, each with a test that failed first
- MINE: "How much did I sleep this week?" got the whole week; a single weight was called "unchanged"; the day was not checked when a message is done again after a stop.
- OLD: with two dentists he sometimes read "name the calendar entry" instead of the question which one.

## Small things, not repaired
- Two of 80 in the Slack fixes: "dentist" with a small d, and "your weight and waist are down from the last measurement 29 days ago". Both are right; my check is too strict.
- The voices still give small advice now and then ("keep your usual routine today").
- "What waits next" for plants needs a plant list; without one there is nothing to find.

## What differs from the handover
- "Tests first": for parts 1 to 5 I wrote the code first and the tests right after. Then I ran them on the old code: all 11 failed there. The later repairs were done tests first.
- "More than three" is read as four or more. With three or less it is as before.

## Test service
Installed; only `lifeos-next` and its watch timer restarted. It says "ready" and names the three channels that are not there yet. Records, log and lists are the same as before. The one known old difference between log and store is still there. The daily backup is on, next run 02:40. Safety copy: `~/lifeos-next-service-backup-64-before`.
Not proven: the new channels, names and pictures in the real Slack. That needs the CEO's steps in `STATUS.md`. All answers of the voices: `results/64/voices.md`.
