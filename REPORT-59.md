# REPORT-59, Part 1: make version C correct (scratch only; nothing live was changed, restarted or installed)
2026-12-28. About 45 minutes of the 5 hours; 0.10 USD of 5. Part 2 is not started.

## Points
| Point | State | Note |
|---|---|---|
| 0 Tidy | done | One program in app/. Versions A, B and the unused scripts are removed (tag h58-end keeps them). |
| 1 Deletes | done | Code reads your message; the model's flags alone do nothing. Stricter than asked, see below. |
| 2 Same fact twice | done | Purchase plus topic-less record gives the purchase only; same owner, topic, numbers gives one. |
| 3 Topics with fields | done | YAML definitions, checked before storing, typed values. Two paths not tried with the real model, see below. |
| 4 Saved lines | done | The program writes them from the read-back result. |
| 5 Privacy | done | store is now false. |
| 6 Check | done | One round; two faults fixed, the affected cases run again. |
| 7 Report | done | |

## Check (point 6)
Unit tests on Node 24.22: 209 of 209 (149 at the start, plus 10 of the program). Each fix had a test that failed first (~/handover/h59/tests-before-fix-*.txt).
| Round | Result |
|---|---|
| 40 requests of handover 58 (regression, not a score) | 40 of 40, delete question right (at least 38 asked) |
| 15 purchases | 15 of 15 |
| Hard cases, 6 x 5 | 30 of 30. Case 5: the weight was in one file, cho/state/body-measurements.md, 5 of 5 |
| New cases, 10 x 5, first round | 48 of 50 |
| TV cases after the fixes | 15 of 15 (arrow complete, incomplete then completed, dropped) |
Middle time 5.0 s, slowest 11.3 s, 4.4 model calls and about 0.0004 USD per request.

## Every failure and its cause
1. New cases, 10 runs (keyboard, oil change) marked failed: MY SCORER looked for the budget file at the wrong path. The kept files were rescored, all 10 right; 48 of 50 includes this.
2. "Watched Arrow", 1 run: the model made up "finished", which needs only the show. FIXED in code: a status your words do not support counts as not given (word lists in the definition, English only).
3. "I dropped Arrow", 1 run: the MODEL asked what you meant and stored nothing. Not fixed. It did not recur in the 5 runs after.
4. Rerun after fix 2, "incomplete then completed" 0 of 5: MY HARNESS made a message ID over 40 characters, and the secret scan reads that as a token. Short ID: 5 of 5. The scan was not changed.
5. Found while looking at 4: a refused try and a refused retry gave two "Not saved" lines. FIXED: one line.
Kept: every failed run's files, store and log in ~/handover/h59/evidence/. No result was written over.

## Where the code differs from what you might assume (please read)
- Approve counts only when a sentence STARTS with approve ("approve <ID>", "yes, approve <ID>") and is no question, refusal or condition.
- "Can you delete ...?" is never an order; it stays pending.
- "New topic only after your yes" is an instruction, not a code check.
- Not tried with the real model (unit tests only): adding a field later, and the propose, then yes, then create path.
- No definition for the free-text topics: lifestyle, health plan, vehicle maintenance schema, budget, investments.
- tv shows was not in the seed; it is added with your definition plus the status word lists.

## Corrections after your review (223 unit tests; tests failed first: tests-before-fix-8.txt)
- A: an order deletes only the one entry your message names (its ID or words of its title). None, several, or another one picked: nothing is deleted and you are asked which.
- B: a number in a required field must be one you said (digits, s1e2, number words), now or earlier in the conversation (last 12 messages). Words like "half" are not read: it asks.
- C: same numbers are a duplicate only when it is also the same thing. The older test is back to its first form.
- D: raw results in results/59.
- Rerun with the real model, 14 cases x 5: 69 of 70. The one miss: "delete the dentist" (1 of 5) was not marked as an order, so you would be asked to approve. Nothing wrong was deleted.

## Privacy of the model call (point 5)
Before: previous_response_id, so responses were stored (application state, at least 30 days). Now: store false, no previous_response_id; the program sends the turn's items back itself, reasoning encrypted.
Still kept by the provider, by its documentation:
- Abuse monitoring logs, which may hold prompts and answers: up to 30 days by default (longer if law or protection of the service requires).
- Prompt caching may keep encrypted tensors on GPU machines for up to 24 hours.
- Removing the first needs Zero Data Retention or Modified Abuse Monitoring, which OpenAI must approve. The table says API data is not used for training.
Kept by us: the last 12 messages per conversation in c-history.sqlite, sent again with each request.
Source (read 2026-12-28): https://developers.openai.com/api/docs/guides/your-data.md and https://developers.openai.com/api/docs/guides/reasoning.md
Search used: "OpenAI API data controls Responses API store false retention 30 days abuse monitoring logs previous_response_id" (openai.com sites only; no project details sent).

## Size
| | before (h58-end) | after |
|---|---|---|
| words of instructions | 980 | 1108 |
| rules | 21 | 23 |
| program, lines of code | 113 | 127 |
| bus, lines of code | 1078 | 1297 |
| topic definitions | 0 | 144 lines of YAML |

## What I would remove
- bus/index.js and openclaw.plugin.json: the plugin for OpenClaw, no longer used by the program.
- The five-agent parts of the bus: waking other agents, question.asked, "who may publish what".
- practice/practice.json and practice2.json: old practice lists.

## Small things seen, not fixed
- The model often leaves out "item" on its first try and needs a second call.
- The model adds a note that repeats the values ("Today's measurements."), and it shows in the Saved line.
- The secret scan refuses any host message ID of 40 characters or more. Slack's are short; check it in Part 2.

## One mistake of mine during the work
While collecting line counts I added a command that would have run the scripts in ops/ (backup, restore, kill switch). Auto mode blocked it; nothing ran, and I did not retry it.
