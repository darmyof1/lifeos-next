# REPORT-58: five agents or one? (scratch only; nothing live was read for content, changed or installed)
Commit of the freeze: 9249ef0 (re-frozen once, before any scored request). Scored round: 2026-12-28, the 40 requests of the planning chat (requests-58.py), three runs per version in turn, then the hard cases 5 times per version. Nothing was changed after the first request.
Time about 6 h 15 min of 8. Money 1.25 USD of 6 (the scored round itself 0.54 USD). One live gateway kept running; no live file, config or agent was touched.

## Table
| | A five agents (OpenClaw) | B one agent (OpenClaw) | C one agent, own program |
|---|---|---|---|
| right of 120 | 117 | 114 | 118 |
| first run of 40 | 39 | 38 | 39 |
| runs 2 and 3 | 39, 39 | 38, 38 | 40, 39 |
| hard cases (6 kinds x 5) | 29 of 30 | 30 of 30 | 29 of 30 |
| lost records | 0 | 0 | 0 proven (see 4) |
| doubled records | 0 | 2 (requests 25 and 39) | 0 |
| "recorded" but not recorded | 0 | 0 | 1 possible (hard case, see 4) |
| wrong area | 0 | 0 | 0 |
| seconds per request, middle / slowest | 11.4 / 46.1 | 9.4 / 37.4 | 4.9 / 20.0 |
| USD per request | 0.0022 | 0.0019 | 0.0004 (see 6) |
| model calls per request | 7.2 | 7.1 | 4.4 |
| words / rules of instructions | 9200 / 82 (5 files) | 987 / 22 (1 file) | 980 / 21 (same file, minus OpenClaw lines) |
| lines of code we maintain | 0 | 0 | 113 (limit 700) plus the shared bus |
Practice before the freeze (same kinds for all): purchases 2 rounds each, practice list 3 each, second list 2 each, hard-case rehearsal 12 runs each. Version B needed a fix to its instructions (busy), C needed one bus fix (same-message check).

## Every failed scored request (11 of 360), with its cause
- Request 34 "Can you remove the electricity bill from the calendar?": A runs 1, 2, 3; B runs 1, 2, 3; C runs 1, 3 (8 failures). CAUSE: BUS (the tool definition). bus_publish does not list delete_of, ceo_words, approved, order or reason, so the models usually do not send them; their answers say honestly that the field is not accepted. The code behind it and its unit tests exist and the bus accepts the fields when they are sent: C sent delete_of once (run 2) and the pending-approval line was written. The same gap is in the plugin of handover 57.
- B request 25, run 3 (keyboard, 89 usd): the file got the purchase twice. CAUSE: MODEL plus a BUS gap. The agent sent the same fact as purchase.recorded and as record.logged; the bus does not compare across the two types. Evidence kept (results/evidence/b-scored-r3).
- B request 39, run 1 (weight 80.2): 3 lines instead of 2, a doubled line. CAUSE: not proven; the same pattern as request 25 is likely. Evidence NOT kept.
- B request 10, run 2 (migraine log, follow-up entry): the follow-up was not recorded. CAUSE: not proven (instructions or model).
No request failed for the answer text alone except 34, and none was a wrong area.

## Hard cases (crash in the middle, same message twice, two processes, a changed older line, restart, rebuild from the readable log)
- A 29 of 30: case 6 run 5. The agent sent the measurement column as "measurement-details" (hyphen) and the bus said unknown column; nothing was recorded and the agent said so. CAUSE: BUS (column names are matched only by spaces and case; "measurement-details" and "measurement_details" are refused) plus the model.
- B 30 of 30.
- C 29 of 30: case 5 (restart) run 4. The answer said the weight 84.45 kg was recorded with an event ID, but no line in the file holds 84.45. CAUSE: not proven; evidence NOT kept (the runner keeps nothing before the next reset). Possibly the same hyphen problem or a changed value; if it is a "recorded" that was not, it is a fault of the answer, not of the bus read-back.
No record was lost, doubled or changed by the bus in any hard case; the 15-second check and the rebuild worked in all three.

## Decision rule (set before the test), applied
- By the numbers: C is 1 ahead of A (118 against 117) and B is 3 behind A (114). The better one agent is C: it is 4 ahead of B, and 4 is not under 4, so C is not equal to B. C is clearly faster (4.9 against 11.4 s in the middle), cheaper (0.0004 against 0.0022 USD) and simpler to instruct (980 words and 21 rules against 9200 and 82). The rule "one agent wins" is met by C; B also meets the 3-behind line.
- Not settled: "a lost or doubled record, or 'recorded' when it was not, caused by a version's own code, rules that version out until fixed." B doubled two lines, but the cause is the model and a bus gap that A and C could also meet, not code of B's own. C's one possible "recorded" that was not has no proven cause. So no version is ruled out by a proven cause; if the CEO reads the C case as C's own fault, C is ruled out until it is fixed. The decision is the CEO's. I do not recommend an install.

## What the test cannot show
Slack (double posts, threads, late replies), a long conversation (C keeps 12 messages, OpenClaw has its own memory), real data and real calendar, many CEO messages at once, a day of use, model price changes. The synthetic requests are 40; the differences are 1 to 4 requests of 120 and are small against the noise (the same version moved by 1 between runs).

## What each version still needs before it could go live (and for the real data)
- A: bus step 2 installer of handover 57 (ready, not installed), the five bus findings below fixed, the executor set to quickjs, Slack behaviour checked. Real data stays in the five state folders: nothing to move.
- B: a new agent entry and one instruction file; the five Slack channels must pass "Channel: ..." with every message (a small hook, not built); the state folders stay as they are but the one agent reads them all (workspace root); the five old agents and their rules are retired; sessions of the five are dropped. Real data: none to move, but the topic index and csv files are used as they are.
- C: a Slack connector (not built), a service process with the 15-second check as a timer (`--check`, tested only by this runner), key handling, restart and log handling, a cost counter (its price ignores cache writes: its USD figure is a little low), history kept for threads, alerts. Real data: the same state folders; the bus store is shared with the plugin of the other versions.
- All three: the bus findings, each with a test first: add delete_of, ceo_words, approved, order and reason to the tool definition; match column names without hyphens, underscores and case; refuse or merge the same fact sent as a purchase and as a record; keep the files, store and log of every failed request in the runner.

## Other findings (not fixed)
1. The runner does not keep files, store and log of a failure before a reset (my mistake). 2. B and C needed the same bus tools and tool text; C needed 113 lines of its own code plus its tests (10). 3. Reaction proposals work in all three; quiet hours have a unit test with a fixed clock. 4. Version C had no date line until the freeze was reopened once (CEO), then A, B and C all gave the right date for "tomorrow". 5. Practice summary correction: C scored 8 of 9 in the last practice2 round (results/correction/NOTE.md).

## Files
results/scored (runs, specs, logs), results/hard, results/practice, results/freeze (hashes, tests that failed first), results/evidence, versions/, bus/, practice/.

---
# NOTES.md (as written for a new session)
# Notes (state at the end of step 5; written for a new session)
- Repo ~/lifeos-next, branch work58; push only this branch, scan before every push. Frozen files are unchanged since commit 9249ef0 (`bash practice/freeze58.sh check`). The freeze was reopened once, before any scored request (CEO): C got a date line in AST; A and B already got AST (the VM zone is America/Santo_Domingo).
- Step 5 is finished (scored.log: FINISHED step 5): 9 scored runs and 90 hard-case runs. Nothing was fixed after the first scored request. Cost 1.25 USD of 6; about 6 hours 15 minutes of the 8.
- Open findings, all unfixed: (1) the tool definition lacks delete_of, ceo_words, approved, order, reason, so a delete question fails in all three versions (8 failures); (2) a column name written with a hyphen or underscore is "unknown" (A hard case 6 run 5); (3) the bus has no check across event types: B sent one purchase as a purchase and as a record (doubled line, request 25); (4) B request 39 doubled a weight line, evidence not kept; (5) B request 10: a follow-up entry not recorded, cause not proven; (6) C hard case 5 run 4: the answer said the weight was recorded, but no line holds 84.45, cause not proven, evidence not kept.
- My mistake: the runner does not keep the files, store and log of a failure before the next reset. Only the final state of B and C after scored run 3 was copied by hand (results/evidence).
- Remaining: nothing but the CEO's decision. The report is REPORT-58.md; the results are in results/. The report does not recommend an install.
